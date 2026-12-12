import {
  PlayerId,
  type ArchivedMembership,
  type GroupId,
  type Membership,
  type Person,
  type Player,
  type PlayerStanding,
  type ResourceName,
  type Row,
} from '@repo/domain'
import { resourceNames, rowKey } from '@repo/domain'
import { type Db } from './db'
import { identityTraits, playingTraits, sameId, without } from './person-player'

/*
 * The row upgrade of Person and Player, P2 (docs/design/person-player.md,
 * sections 6.2 and 6.3), written once for the API's row upgrade
 * (`apps/api/src/upgrades.ts`), the seed and the proof.
 *
 * Each player of today's shape becomes its group's Player, its membership
 * (or removal) folded in; a player named only by a day of a group (a hired
 * keeper) becomes a visitor there. An account holder becomes a Person with
 * today's id, linked; their Player in the group they joined first keeps
 * today's id, and in each other group they get a Player whose id is derived
 * from today's and the group's, that group's rows re-pointed to it. A
 * deleted group's memberships fold the same way.
 *
 * It is planned whole before anything is written: what the rule cannot
 * resolve refuses the whole upgrade (`problems`), and nothing is written.
 * Run twice it changes nothing the first run made: a Player of P2's shape is
 * kept, and only what was written in today's shape meanwhile (a membership
 * row, a removal, a personal value P1 wrote on the Person's Player after a
 * rollback) is folded in.
 */

export type FoldPlan = {
  /** What the rule cannot resolve. Any one refuses the upgrade. */
  problems: string[]
  /** For the proof and the report: who became what. */
  summary: {
    people: number
    players: number
    visitors: number
    derived: { from: string; to: string; groupId: string }[]
    membershipsFolded: number
    removalsFolded: number
  }
  /** Writes the plan. Call only when `problems` is empty. */
  apply: () => readonly ResourceName[]
}

/** The id of an account holder's Player in a group other than their first: the same on every run. */
export function derivedPlayerId(playerId: string, groupId: string): PlayerId {
  return PlayerId.parse(`${playerId}~${groupId}`)
}

/** Rows outside any group: they name a Person (or a venue's people), never re-pointed. */
const outside = new Set<ResourceName>([
  'players',
  'people',
  'venues',
  'venueChanges',
  'clubs',
  'bookings',
  'venueMedia',
  'photos',
  'availabilities',
])

/** Keys that name a Person inside a group's rows (design Appendix B): never a Player. */
const personKeys: Partial<Record<ResourceName, ReadonlySet<string>>> = {
  /* A call's applicant: `applications[].playerId`. */
  openCalls: new Set(['playerId']),
  /* A group invitation's invitee. */
  groupInvitations: new Set(['playerId', 'personId']),
}

function text(row: unknown, key: string): string | undefined {
  if (typeof row !== 'object' || row === null) return undefined
  const value: unknown = Reflect.get(row, key)
  return typeof value === 'string' ? value : undefined
}

/** The group a row belongs to; `undefined` for a row outside any group or an open championship's. */
export function groupOfRow(db: Db, name: ResourceName, row: unknown): string | undefined {
  if (outside.has(name)) return undefined
  if (name === 'groups') return text(row, 'id')
  const own = text(row, 'groupId')
  if (own !== undefined) return own
  if (name === 'mediaFiles') return text(Reflect.get(row as object, 'owner'), 'groupId')
  const sessionId = text(row, 'sessionId')
  if (sessionId !== undefined) return db.get('sessions', sessionId)?.groupId
  const competitionId = text(row, 'competitionId')
  if (competitionId !== undefined) return db.get('competitions', competitionId)?.groupId
  const matchId = text(row, 'matchId')
  if (matchId !== undefined) {
    const match = db.get('matches', matchId)
    return match === undefined ? undefined : groupOfRow(db, 'matches', match)
  }
  const mediaId = text(row, 'mediaId')
  if (mediaId !== undefined) return db.get('media', mediaId)?.groupId
  const context: unknown =
    typeof row === 'object' && row !== null ? Reflect.get(row, 'context') : undefined
  if (context !== undefined) return groupOfRow(db, name, context)
  return undefined
}

/** Every string in a value, but under the keys skipped. */
function stringsIn(
  value: unknown,
  skip: ReadonlySet<string> | undefined,
  into: (id: string) => void,
): void {
  if (typeof value === 'string') {
    into(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) stringsIn(item, skip, into)
    return
  }
  if (typeof value !== 'object' || value === null) return
  for (const [key, inner] of Object.entries(value)) {
    if (skip?.has(key)) continue
    stringsIn(inner, skip, into)
  }
}

/** The value with every string named in `ids` replaced, but under the keys skipped. */
function repointed(
  value: unknown,
  ids: ReadonlyMap<string, string>,
  skip: ReadonlySet<string> | undefined,
): unknown {
  if (typeof value === 'string') return ids.get(value) ?? value
  if (Array.isArray(value)) return value.map((item) => repointed(item, ids, skip))
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      skip?.has(key) ? inner : repointed(inner, ids, skip),
    ]),
  )
}

/**
 * Put a row whose people were re-pointed. A row keyed by who it names (a
 * tie, a notice seen) moves to its new key; a tie left between one Player
 * and itself means nothing and goes; a tie keeps its pair in id order.
 */
export function putRepointed<Name extends ResourceName>(
  db: Db,
  name: Name,
  before: Row<Name>,
  after: Row<Name>,
): void {
  let next = after
  if (name === 'ties') {
    const tie = after as Row<'ties'>
    if (tie.a === tie.b) {
      db.remove(name, rowKey(name, before))
      return
    }
    if (tie.b < tie.a) next = { ...tie, a: tie.b, b: tie.a } as Row<Name>
  }
  const was = rowKey(name, before)
  if (rowKey(name, next) !== was) db.remove(name, was)
  db.put(name, next)
}

/**
 * Make a group's rows name other Players: every row of the group, and its
 * Players' own rows (who brought them), but never a key that names a Person
 * (a call's applicant, an invitation's invitee). Answers what it touched.
 */
export function repointGroup(
  db: Db,
  groupId: string,
  ids: ReadonlyMap<string, string>,
): Set<ResourceName> {
  const touched = new Set<ResourceName>()
  for (const name of resourceNames) {
    if (outside.has(name)) continue
    for (const row of db.rows(name)) {
      if (groupOfRow(db, name, row) !== groupId) continue
      const next = repointed(row, ids, personKeys[name]) as Row<ResourceName>
      if (JSON.stringify(next) === JSON.stringify(row)) continue
      putRepointed(db, name, row, next)
      touched.add(name)
    }
  }
  for (const row of db.rows('players')) {
    if (row.groupId !== groupId) continue
    const { id, personId, ...rest } = row
    const moved = repointed(rest, ids, undefined) as typeof rest
    if (JSON.stringify(moved) === JSON.stringify(rest)) continue
    db.put('players', { ...moved, id, ...(personId === undefined ? {} : { personId }) })
    touched.add('players')
  }
  return touched
}

/**
 * Whether two Players of a group meet on one day: both answered or played
 * one pelada, both are named in one match, or both voted in one poll. One
 * human cannot be both, so such two are never joined.
 */
export function meetOnADay(db: Db, groupId: string, a: string, b: string): boolean {
  const days = new Map<string, Set<string>>()
  function seen(day: string, row: unknown): void {
    const ids = days.get(day) ?? new Set<string>()
    days.set(day, ids)
    stringsIn(row, undefined, (id) => {
      if (id === a || id === b) ids.add(id)
    })
  }
  for (const name of ['attendances', 'teams', 'tallies', 'polls'] as const) {
    for (const row of db.rows(name)) {
      if (groupOfRow(db, name, row) === groupId) seen(`s:${row.sessionId}`, row)
    }
  }
  for (const match of db.rows('matches')) {
    if (groupOfRow(db, 'matches', match) !== groupId) continue
    seen(`m:${match.id}`, match)
  }
  for (const event of db.rows('matchEvents')) {
    if (groupOfRow(db, 'matchEvents', event) === groupId) seen(`m:${event.matchId}`, event)
  }
  for (const poll of db.rows('competitionPolls')) {
    if (groupOfRow(db, 'competitionPolls', poll) === groupId) seen(`c:${poll.id}`, poll)
  }
  return [...days.values()].some((ids) => ids.size === 2)
}

type Tie = {
  groupId: GroupId
  kind: 'member' | 'left' | 'visitor'
  /** The membership or removal it folds, if any. */
  membership?: Membership | ArchivedMembership
  live: boolean
  /** How many of the group's rows name them: the tie-break between two groups joined on one day. */
  named: number
}

function standingOf(tie: Tie): PlayerStanding {
  const membership = tie.membership
  if (tie.kind === 'visitor' || membership === undefined) return { kind: 'visitor' }
  const base = {
    role: membership.role,
    billing: membership.billing,
    ...(membership.invitedBy === undefined ? {} : { invitedBy: membership.invitedBy }),
    joinedAt: membership.joinedAt,
  }
  if (tie.kind === 'member') return { kind: 'member', ...base }
  const leftAt = 'leftAt' in membership ? membership.leftAt : undefined
  return { kind: 'left', ...base, ...(leftAt === undefined ? {} : { leftAt }) }
}

/** Who someone is and how they play, as a Person keeps it, from a player of today's shape. */
/** The Person an account holder's Player starts: who they are, how they play, their code. */
export function personFrom(player: Player): Person {
  const traits = Object.fromEntries(
    [...identityTraits, ...playingTraits, 'code' as const].flatMap((trait) =>
      player[trait] === undefined ? [] : [[trait, player[trait]]],
    ),
  )
  return {
    ...traits,
    id: player.id,
    firstName: player.firstName,
    ageBand: player.ageBand,
    identityVerified: player.account?.kind === 'claimed' && player.account.identityVerified,
  } as unknown as Person
}

/** The record a group keeps of a linked Player: its names, as recorded when it was made. */
export function recordOfLinked(
  player: Player,
): Pick<Player, 'firstName' | 'lastName' | 'account' | 'ageBand'> {
  return {
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    account: { kind: 'claimed', identityVerified: false },
    ageBand: player.ageBand === 'withheld' ? 'adult' : player.ageBand,
  }
}

function earliest(a: Tie, b: Tie): number {
  if (a.live !== b.live) return a.live ? -1 : 1
  const kinds = { member: 0, left: 0, visitor: 1 }
  if (kinds[a.kind] !== kinds[b.kind]) return kinds[a.kind] - kinds[b.kind]
  const at = (a.membership?.joinedAt ?? '').localeCompare(b.membership?.joinedAt ?? '')
  if (at !== 0) return at
  if (a.named !== b.named) return b.named - a.named
  return a.groupId.localeCompare(b.groupId)
}

/** Two rows with the same fields and values, in any order. */
function sameRow(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b)
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner !== null && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  )
}

export function planFold(db: Db): FoldPlan {
  const problems: string[] = []
  const players = db.rows('players')
  const byId = new Map(players.map((row) => [row.id as string, row]))
  const deletedGroups = new Set(
    db
      .deletions()
      .filter((row) => row.kind === 'group')
      .map((row) => row.id),
  )

  /* Who each group's rows name, and how often: the ties of a day, and the tie-break. */
  const named = new Map<string, Map<string, number>>()
  const attended = new Map<string, Set<string>>()
  const groupRows: { name: ResourceName; row: Row<ResourceName>; groupId: string }[] = []
  for (const name of resourceNames) {
    if (outside.has(name) || name === 'memberships') continue
    for (const row of db.rows(name)) {
      const groupId = groupOfRow(db, name, row)
      if (groupId === undefined) continue
      groupRows.push({ name, row, groupId })
      const counts = named.get(groupId) ?? new Map<string, number>()
      named.set(groupId, counts)
      stringsIn(row, personKeys[name], (id) => {
        if (byId.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
      })
      if (name === 'attendances') {
        const ids = attended.get(groupId) ?? new Set<string>()
        attended.set(groupId, ids)
        ids.add(String((row as Row<'attendances'>).playerId))
      }
    }
  }
  function timesNamed(groupId: string, playerId: string): number {
    return named.get(groupId)?.get(playerId) ?? 0
  }

  /* Each player's ties: memberships, removals (not put back), days as a visitor. */
  const ties = new Map<string, Tie[]>()
  function tie(playerId: string, next: Tie): void {
    const list = ties.get(playerId) ?? []
    if (list.some((row) => row.groupId === next.groupId)) return
    ties.set(playerId, [...list, next])
  }
  const membershipRows = db.rows('memberships')
  for (const membership of membershipRows) {
    tie(membership.playerId, {
      groupId: membership.groupId,
      kind: 'member',
      membership,
      live: !deletedGroups.has(membership.groupId),
      named: timesNamed(membership.groupId, membership.playerId),
    })
  }
  const removals: ArchivedMembership[] = []
  for (const player of players) {
    for (const removal of db.archivedMembershipsOf(player.id)) {
      removals.push(removal)
      tie(player.id, {
        groupId: removal.groupId,
        kind: 'left',
        membership: removal,
        live: !deletedGroups.has(removal.groupId),
        named: timesNamed(removal.groupId, player.id),
      })
    }
  }
  for (const [groupId, ids] of attended) {
    for (const playerId of ids) {
      tie(playerId, {
        groupId: groupId as GroupId,
        kind: 'visitor',
        live: !deletedGroups.has(groupId),
        named: timesNamed(groupId, playerId),
      })
    }
  }

  /* A group's rows naming someone with no tie there. */
  for (const [groupId, counts] of named) {
    for (const playerId of counts.keys()) {
      const player = byId.get(playerId)
      if (player === undefined) continue
      const own = player.groupId === groupId
      const tied = (ties.get(playerId) ?? []).some((row) => row.groupId === groupId)
      if (!own && !tied) problems.push(`Group ${groupId} names ${playerId}, who is not in it`)
    }
  }

  const puts: { [Name in ResourceName]?: Row<Name>[] } = {}
  function put<Name extends ResourceName>(name: Name, row: Row<Name>): void {
    const list = (puts[name] ?? []) as Row<Name>[]
    list.push(row)
    ;(puts as Record<string, unknown>)[name] = list
  }
  const repoint = new Map<string, Map<string, string>>()
  const summary: FoldPlan['summary'] = {
    people: 0,
    players: 0,
    visitors: 0,
    derived: [],
    membershipsFolded: membershipRows.length,
    removalsFolded: removals.length,
  }
  const people = new Map(db.rows('people').map((row) => [row.id as string, row]))

  for (const player of players) {
    const list = [...(ties.get(player.id) ?? [])].sort(earliest)
    /* A Player of P2's shape keeps its group and id; only a tie folded meanwhile is added. */
    if (player.groupId !== undefined) {
      const ownTie = list.find((row) => row.groupId === player.groupId)
      let next: Player = player
      if (ownTie !== undefined && ownTie.kind !== 'visitor') {
        const membership = ownTie.membership
        next = {
          ...next,
          standing: standingOf(ownTie),
          ...(membership === undefined
            ? {}
            : {
                membershipId: next.membershipId ?? membership.id,
                attributes: membership.attributes,
                ...(membership.playstyles === undefined
                  ? {}
                  : { playstyles: membership.playstyles }),
              }),
        }
      }
      /* Personal values P1 wrote on the Person's own Player after a rollback go to the Person. */
      const person = player.personId === undefined ? undefined : people.get(player.personId)
      if (person !== undefined && sameId(player.id, person.id)) {
        const carried: Record<string, unknown> = {}
        for (const trait of [...identityTraits, 'code' as const]) {
          if (trait === 'firstName' || trait === 'lastName' || trait === 'ageBand') continue
          if (player[trait] !== undefined) carried[trait] = player[trait]
        }
        const verified = player.account?.kind === 'claimed' && player.account.identityVerified
        if (Object.keys(carried).length > 0 || verified) {
          put('people', { ...person, ...carried, ...(verified ? { identityVerified: true } : {}) })
          const stripped: Record<string, unknown> = { ...next }
          for (const key of Object.keys(carried)) Reflect.deleteProperty(stripped, key)
          stripped.account = { kind: 'claimed', identityVerified: false }
          next = stripped as Player
        }
      }
      if (next !== player) put('players', next)
      const others = list.filter((row) => row.groupId !== player.groupId)
      if (player.personId === undefined && others.some((row) => row.live)) {
        problems.push(`${player.id} has no account and is in more than one live group`)
        continue
      }
      for (const other of others) addDerived(player, player.personId, other)
      continue
    }

    /* The fold reads the old shape: the one reader of a Player's own `account` (P3c), until P3d. */
    const claimed = player.account?.kind === 'claimed'
    if (!claimed && list.filter((row) => row.live).length > 1) {
      problems.push(`${player.id} has no account and is in more than one live group`)
      continue
    }
    const person = claimed ? (people.get(player.id) ?? personFrom(player)) : undefined
    if (person !== undefined && !people.has(person.id)) {
      put('people', person)
      summary.people += 1
    }
    const [first, ...rest] = list
    if (first === undefined) {
      /* An account holder in no group is a Person only; a guest in none stays as it is. */
      if (person !== undefined)
        put('players', { ...player, ...recordOfLinked(player), personId: person.id })
      continue
    }
    const base: Player =
      person === undefined
        ? player
        : { id: player.id, ...recordOfLinked(player), personId: person.id }
    put('players', playerOf(base, first))
    for (const other of rest) addDerived(player, person?.id, other)
  }

  function playerOf(base: Player, at: Tie): Player {
    summary.players += 1
    if (at.kind === 'visitor') summary.visitors += 1
    const membership = at.membership
    /* A code is the Person's (`people_code` and `players_code` are each unique). */
    const keep = base.personId === undefined ? base : without(base, ['code'])
    return {
      ...keep,
      groupId: at.groupId,
      standing: standingOf(at),
      ...(membership === undefined
        ? {}
        : {
            membershipId: membership.id,
            attributes: membership.attributes,
            ...(membership.playstyles === undefined ? {} : { playstyles: membership.playstyles }),
          }),
    }
  }

  function addDerived(player: Player, personId: string | undefined, at: Tie): void {
    const id = derivedPlayerId(player.id, at.groupId)
    const existing = byId.get(id)
    if (existing !== undefined && existing.groupId !== at.groupId) {
      problems.push(`The id ${id} is taken`)
      return
    }
    if (existing !== undefined) return
    const record = without(player, [
      'groupId',
      'standing',
      'membershipId',
      'attributes',
      'playstyles',
    ])
    const base =
      personId === undefined
        ? ({ ...record, id } as Player)
        : ({ id, ...recordOfLinked(player), personId } as Player)
    put('players', playerOf(base, at))
    summary.derived.push({ from: player.id, to: id, groupId: at.groupId })
    const ids = repoint.get(at.groupId) ?? new Map<string, string>()
    ids.set(player.id, id)
    repoint.set(at.groupId, ids)
  }

  return {
    problems,
    summary,
    apply() {
      const touched = new Set<ResourceName>()
      /* The new Players first, then every row of a group whose people got a Player of their own there. */
      const planned = new Map<string, Player>()
      for (const row of puts.players ?? []) planned.set(row.id, row)
      for (const [name, rows] of Object.entries(puts) as [ResourceName, Row<ResourceName>[]][]) {
        if (name === 'players') continue
        const there = new Set(db.rows(name).map(canonical))
        for (const row of rows) {
          if (there.has(canonical(row))) continue
          db.put(name, row)
          touched.add(name)
        }
      }
      for (const row of planned.values()) {
        const ids = row.groupId === undefined ? undefined : repoint.get(row.groupId)
        const { id, personId, ...rest } = row
        const moved = ids === undefined ? rest : (repointed(rest, ids, undefined) as typeof rest)
        const next = { ...moved, id, ...(personId === undefined ? {} : { personId }) }
        /* A second run finds the rows as the first left them, in whatever order of fields. */
        if (sameRow(db.get('players', id), next)) continue
        db.put('players', next)
        touched.add('players')
      }
      for (const { name, row, groupId } of groupRows) {
        const ids = repoint.get(groupId)
        if (ids === undefined) continue
        const next = repointed(row, ids, personKeys[name]) as Row<ResourceName>
        if (JSON.stringify(next) === JSON.stringify(row)) continue
        putRepointed(db, name, row, next)
        touched.add(name)
      }
      /* Players of P2's shape not planned again, whose group's rows name someone re-pointed (an `invitedBy`). */
      for (const row of db.rows('players')) {
        if (planned.has(row.id) || row.groupId === undefined) continue
        const ids = repoint.get(row.groupId)
        if (ids === undefined) continue
        const { id, personId, ...rest } = row
        const moved = repointed(rest, ids, undefined) as typeof rest
        if (JSON.stringify(moved) === JSON.stringify(rest)) continue
        db.put('players', { ...moved, id, ...(personId === undefined ? {} : { personId }) })
        touched.add('players')
      }
      for (const membership of membershipRows) db.remove('memberships', membership.id)
      if (membershipRows.length > 0) touched.add('memberships')
      for (const removal of removals) db.forgetArchivedMembership(removal.id)
      /* A Person's face names the Person too. */
      for (const photo of db.rows('photos')) {
        if (photo.personId === undefined && db.get('people', photo.playerId) !== undefined) {
          db.put('photos', { ...photo, personId: photo.playerId as unknown as Person['id'] })
          touched.add('photos')
        }
      }
      return [...touched]
    },
  }
}

/**
 * What P3b does with a Player that has no group (design section 6.3). P2 made
 * an account holder in no group a Person with their id, and left their row
 * beside it as a Player of no group, linked to that Person: it keeps every
 * field it had, and the Person took each trait it holds (`personFrom`). From
 * P3b no Player is stored without its group, so that one is dropped, but only
 * when it shares its Person's id, so the rows outside any group that name the
 * id (photos, availabilities, bookings) still find the Person, and only when
 * nothing else names it: no row of a group (memberships and the retired
 * resources included, since the fold has run first), no other Player and no
 * archived membership. Anything else is a problem, and the release stops on
 * it, writing nothing.
 */
export type SettlePlan = {
  /** Players dropped: groupless, linked to a live Person, named by nothing. */
  drop: readonly string[]
  /** Why each other Player without a group or standing cannot be stored. */
  problems: readonly string[]
}

export function planSettle(db: Db): SettlePlan {
  const loose = db.rows('players').filter((player) => player.groupId === undefined)
  if (loose.length === 0) return { drop: [], problems: [] }
  const ids = new Set<string>(loose.map((player) => player.id))
  /* Where each loose id is named: the fold's own reading of which strings name a Player. */
  const named = new Map<string, Set<string>>()
  function note(id: string, where: string): void {
    if (!ids.has(id)) return
    const places = named.get(id) ?? new Set<string>()
    places.add(where)
    named.set(id, places)
  }
  for (const name of resourceNames) {
    /* Outside any group a row names a Person, who keeps the id (`outside`); Players are read below. */
    if (outside.has(name)) continue
    for (const row of db.rows(name)) {
      stringsIn(row, new Set([...(personKeys[name] ?? []), 'personId']), (id) => {
        note(id, name)
      })
    }
  }
  /* Another Player's `personId` is its Person: the account that joined a group since P2. */
  const onlyPerson = new Set(['personId'])
  for (const player of db.rows('players')) {
    stringsIn(player, onlyPerson, (id) => {
      if (id !== player.id) note(id, 'players')
    })
  }
  for (const id of ids) {
    if (db.archivedMembershipsOf(id).length > 0) note(id, 'removed memberships')
  }
  const drop: string[] = []
  const problems: string[] = []
  for (const player of loose) {
    const person = player.personId === undefined ? undefined : db.get('people', player.personId)
    const places = named.get(player.id)
    if (person === undefined) problems.push(`player ${player.id} has no group and no Person`)
    else if (!sameId(player.id, person.id))
      problems.push(`player ${player.id} has no group and its Person is ${person.id}`)
    else if (places !== undefined)
      problems.push(
        `player ${player.id} has no group and is named by ${[...places].sort().join(', ')}`,
      )
    else drop.push(player.id)
  }
  return { drop: drop.sort(), problems }
}
