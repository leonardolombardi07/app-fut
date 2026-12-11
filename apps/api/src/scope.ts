import {
  can,
  playerForOthers,
  type Person,
  type Player,
  type ResourceName,
  type Row,
} from '@repo/domain'
import {
  actorFrom,
  membershipsOf,
  playersOf,
  visibleMembershipsOf,
  visibleRows,
  type Db,
} from '@repo/mocks'
import { scopeOfRow } from './typed-store'

/*
 * Who reads what (docs/backend.md, "Typed store", "Reading"), in one place,
 * for both engines: every list (`GET /api/v1/{resource}`), every file and the
 * change feed pass through here. The named queries scope themselves in
 * `@repo/mocks` `queries.ts`; a visitor's reads are `publicRows`.
 *
 * Field-level rules (architecture.md section 10) are not here yet, but for
 * one (`playersAsRead`): otherwise a row that is visible is visible whole, as
 * it was before this module. Two rules hold with `READ_SCOPE` off too:
 * `playersAsRead` and team drafts (`draftsAsRead`).
 */

/** What a signed-in person may read, worked out once per request. */
export type Reader = {
  /** The signed-in person: their Person's id once they have one, else today's player id. */
  actor: string
  /**
   * The actor and each of their Players (docs/design/person-player.md): a
   * row about any of them is theirs. Only the actor itself until P2 writes
   * Persons.
   */
  selves: ReadonlySet<string>
  /** The groups they are a member of (any role). */
  groups: ReadonlySet<string>
  /** Groups where they may see `ties`. */
  ties: ReadonlySet<string>
  /** Groups whose roster they manage: they see that group's invitations to others. */
  roster: ReadonlySet<string>
  /** They manage calls somewhere: they see every availability, to answer an open call. */
  calls: boolean
  /** Groups whose board they may operate: they read a day's team drafts there. */
  board: ReadonlySet<string>
  /** Groups whose championships they manage: they read a championship's team drafts there. */
  championships: ReadonlySet<string>
  /** Groups whose caixa they manage: they read everyone's payment claims there. */
  caixa: ReadonlySet<string>
  /** Everyone in one of their groups, themselves included. */
  teammates: ReadonlySet<string>
}

export function readerOf(db: Db, actorId: string): Reader {
  /* An actor with no row reads as before: as themself, in no group. */
  const actor = actorFrom(db, actorId) ?? actorId
  const selves = selvesOf(db, actorId)
  const groups = new Set<string>()
  const ties = new Set<string>()
  const roster = new Set<string>()
  const board = new Set<string>()
  const championships = new Set<string>()
  const caixa = new Set<string>()
  let calls = false
  for (const membership of visibleMembershipsOf(db)) {
    if (!selves.has(membership.playerId)) continue
    groups.add(membership.groupId)
    if (can(membership.role, 'ties.view')) ties.add(membership.groupId)
    if (can(membership.role, 'roster.edit')) roster.add(membership.groupId)
    if (can(membership.role, 'board.operate')) board.add(membership.groupId)
    if (can(membership.role, 'competition.manage')) championships.add(membership.groupId)
    if (can(membership.role, 'ledger.edit')) caixa.add(membership.groupId)
    if (can(membership.role, 'call.manage')) calls = true
  }
  const teammates = new Set<string>(selves)
  for (const membership of membershipsOf(db)) {
    if (groups.has(membership.groupId)) teammates.add(membership.playerId)
  }
  /* A teammate's Person is seen where their Player is. */
  for (const player of db.rows('players')) {
    if (player.personId !== undefined && teammates.has(player.id)) teammates.add(player.personId)
  }
  return { actor, selves, groups, ties, roster, calls, board, championships, caixa, teammates }
}

/**
 * The scopes a reader hears of in the change feed: their groups' and
 * `to:<themself>` (an invitation or a membership of theirs). Every other scope
 * (a person's row, a venue, an open championship, `*` for groups and open
 * calls) is told to everyone, names of resources only.
 */
export function feedScopes(reader: Reader): string[] {
  return [
    ...[...reader.groups].map((group) => `g:${group}`),
    ...[...reader.selves].map((self) => `to:${self}`),
  ].sort()
}

function lookupIn(db: Db) {
  return (resource: ResourceName, key: string): unknown => db.get(resource, key)
}

/** A row's scope, or null when its parent is gone. */
function scopeOf(db: Db, resource: ResourceName, row: unknown): string | null {
  try {
    return scopeOfRow(resource, row, lookupIn(db))
  } catch {
    /* A parent that is not there: nobody but the operator sees an orphan. */
    return null
  }
}

/**
 * Whether a row of a group-owned resource is the reader's to see. An open
 * championship or league (`k:`, `s:`: no group) is public, so every
 * signed-in person sees it, as a visitor does through `publicRows`.
 */
function seesGroupRow(reader: Reader, db: Db, resource: ResourceName, row: unknown): boolean {
  const scope = scopeOf(db, resource, row)
  if (scope === null) return false
  if (scope.startsWith('k:') || scope.startsWith('s:')) return true
  if (!scope.startsWith('g:')) return false
  const group = scope.slice(2)
  if (resource === 'ties') return reader.ties.has(group)
  return reader.groups.has(group)
}

/**
 * A team draft (architecture.md section 10) is read only by whoever may make
 * it: a day's by who may operate that group's board, a championship's by who
 * manages that group's championships, as `draftsAllowed` in `@repo/mocks`
 * checks the writes. A plain member reads none.
 */
function seesDraft(reader: Reader, db: Db, row: unknown): boolean {
  const scope = scopeOf(db, 'teamDrafts', row)
  if (!scope?.startsWith('g:')) return false
  const group = scope.slice(2)
  return fieldOf(fieldOf(row, 'context'), 'kind') === 'competition'
    ? reader.championships.has(group)
    : reader.board.has(group)
}

/** Every string a row holds, at any depth: the ids it names. */
function idsIn(value: unknown, into: Set<string>): void {
  if (typeof value === 'string') into.add(value)
  else if (Array.isArray(value)) for (const inner of value) idsIn(inner, into)
  else if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) idsIn(inner, into)
  }
}

/**
 * The ids named by the rows a reader sees outside `players`, `groups` and
 * `photos`: teammates, removed members of past matches, an opponent, the
 * group of an invitation. A person or group named nowhere
 * the reader looks is not theirs to list.
 */
function namedIds(reader: Reader, db: Db): Set<string> {
  const named = new Set<string>([...reader.selves, ...reader.groups])
  for (const resource of Object.keys(ownerRules) as ResourceName[]) {
    if (
      resource === 'players' ||
      resource === 'people' ||
      resource === 'groups' ||
      resource === 'photos'
    )
      continue
    for (const row of visibleTo(reader, db, resource, visibleRows(db, resource))) {
      idsIn(row, named)
    }
  }
  return named
}

/**
 * Whether the reader sees a person: themself or a member of one of their
 * groups (`teammates`, worked out once per request: a page of avatars asks
 * this once per photo); else anyone a row they see names.
 */
function seesPerson(reader: Reader, playerId: string, named: () => Set<string>): boolean {
  return reader.teammates.has(playerId) || named().has(playerId)
}

type Rule = (reader: Reader, db: Db, row: unknown, named: () => Set<string>) => boolean

function fieldOf(row: unknown, name: string): unknown {
  return typeof row === 'object' && row !== null ? Reflect.get(row, name) : undefined
}

/**
 * One rule per resource: `shared` rows (the venue directory and the agenda)
 * are every signed-in person's; `group` rows their group's. `named` is computed only when a list of people,
 * groups or photos is asked for, and at most once per request.
 */
const ownerRules: Record<ResourceName, Rule | 'group' | 'shared'> = {
  players: (reader, _db, row, named) => seesPerson(reader, String(fieldOf(row, 'id')), named),
  /* A Person is seen as their Players are: by themself, a teammate, or where a row names them. */
  people: (reader, _db, row, named) => seesPerson(reader, String(fieldOf(row, 'id')), named),
  groups: (_reader, _db, row, named) => named().has(String(fieldOf(row, 'id'))),
  photos: (reader, _db, row, named) => seesPerson(reader, String(fieldOf(row, 'playerId')), named),
  availabilities: (reader, _db, row) =>
    reader.calls || reader.selves.has(String(fieldOf(row, 'playerId'))),
  groupInvitations: (reader, _db, row) =>
    reader.selves.has(String(fieldOf(row, 'playerId'))) ||
    reader.roster.has(String(fieldOf(row, 'groupId'))),
  mediaFiles: (reader, db, row) => {
    const owner = fieldOf(row, 'owner')
    /* A venue's pictures are the directory's. */
    if (fieldOf(owner, 'groupId') === undefined) return true
    return seesGroupRow(reader, db, 'mediaFiles', row)
  },
  venues: 'shared',
  venueChanges: 'shared',
  clubs: 'shared',
  venueMedia: 'shared',
  bookings: 'shared',
  /*
   * A call is its group's (C21.21): every applicant's id is on it. Whoever
   * answers one from outside reads it by query (`myCalls`, `discoverFeed`,
   * `keeperJob`), with their own answer alone.
   */
  openCalls: 'group',
  memberships: 'group',
  attributeChanges: 'group',
  invites: 'group',
  sessions: 'group',
  attendances: 'group',
  teams: 'group',
  nextMatches: 'group',
  teamDrafts: (reader, db, row) => seesDraft(reader, db, row),
  tallies: 'group',
  ties: 'group',
  matches: 'group',
  matchEvents: 'group',
  ledger: 'group',
  /* Who says they paid what is theirs and the caixa's managers' (`seesClaim`), not the group's. */
  paymentClaims: (reader, _db, row) =>
    reader.selves.has(String(fieldOf(row, 'playerId'))) ||
    reader.caixa.has(String(fieldOf(row, 'groupId'))),
  attachments: 'group',
  media: 'group',
  mediaNotes: 'group',
  pools: 'group',
  competitions: 'group',
  rulings: 'group',
  competitionLog: 'group',
  noticesSeen: 'group',
  series: 'group',
  polls: 'group',
  competitionPolls: 'group',
  vouches: 'group',
  reviews: 'group',
  overrides: 'group',
}

/** The rows of `resource` the reader may see, of those given (already without deleted ones). */
export function visibleTo<Name extends ResourceName>(
  reader: Reader,
  db: Db,
  resource: Name,
  rows: readonly Row<Name>[],
): Row<Name>[] {
  const rule = ownerRules[resource]
  if (rule === 'shared') return [...rows]
  if (rule === 'group') return rows.filter((row) => seesGroupRow(reader, db, resource, row))
  let memo: Set<string> | undefined
  function named(): Set<string> {
    memo ??= namedIds(reader, db)
    return memo
  }
  return rows.filter((row) => rule(reader, db, row, named))
}

/**
 * The team drafts a person reads with `READ_SCOPE` off, where every other list
 * is still whole: drafts are only ever read by who may make them (`seesDraft`),
 * so this rule holds on both paths, and no screen of this release or the one
 * before reads drafts anywhere else.
 */
export function draftsAsRead(db: Db, actor: string): Row<'teamDrafts'>[] {
  return visibleTo(readerOf(db, actor), db, 'teamDrafts', visibleRows(db, 'teamDrafts'))
}

/**
 * A field-level rule, applied to every list of players whether `READ_SCOPE`
 * is on or not: an `adultFrom` tells a birthday, so only its person reads it;
 * everyone else gets the row as `playerForOthers` makes it. A visitor's rows
 * (`publicRows`) never had the field.
 *
 * With the reader's groups given (`READ_SCOPE` on), a Player that says its
 * group (P2's shape, docs/design/person-player.md) also loses its group's
 * view for a reader outside that group: its standing and the group's ratings
 * were a membership's, which only the group reads.
 */
export function playersAsRead(
  rows: readonly Player[],
  selves: ReadonlySet<string>,
  groups?: ReadonlySet<string>,
): Player[] {
  return rows.map((row) => {
    const own = selves.has(row.id) || (row.personId !== undefined && selves.has(row.personId))
    const shown = own ? row : playerForOthers(row)
    if (own || groups === undefined || row.groupId === undefined || groups.has(row.groupId)) {
      return shown
    }
    const rest = { ...shown }
    delete rest.standing
    delete rest.membershipId
    delete rest.attributes
    delete rest.playstyles
    return rest
  })
}

/** The same field-level rule for Persons: an `adultFrom` is only its person's to read. */
export function peopleAsRead(rows: readonly Person[], selves: ReadonlySet<string>): Person[] {
  return rows.map((row) => {
    if (selves.has(row.id) || row.adultFrom === undefined) return row
    const rest = { ...row }
    delete rest.adultFrom
    return rest
  })
}

/** Who the actor is, for the field-level rules when `READ_SCOPE` is off. */
export function selvesOf(db: Db, actorId: string): ReadonlySet<string> {
  const found = actorFrom(db, actorId)
  const selves = new Set<string>(found === undefined ? [] : playersOf(db, found))
  selves.add(found ?? actorId)
  return selves
}

/** The resource whose row describes a stored file, by the path it is read under. */
const fileRows = {
  files: 'attachments',
  photos: 'photos',
  media: 'mediaFiles',
} as const satisfies Record<string, ResourceName>

/** Whether the reader may download a file: only when they see the row that describes it. */
export function mayReadFile(
  reader: Reader,
  db: Db,
  kind: keyof typeof fileRows,
  id: string,
): boolean {
  const resource = fileRows[kind]
  const row = db.get(resource, id)
  if (row === undefined) return false
  return visibleTo(reader, db, resource, [row]).length === 1
}
