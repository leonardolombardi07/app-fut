import { type ResourceName, type Row } from '@repo/domain'
import { resourceNames, rowKey } from '@repo/domain'
import { type Db } from './db'

/*
 * Re-pointing a group's rows from one Player to another, for the commands
 * that move who a group's rows name (linking a guest to someone with an
 * account, joining two Players of one person). Written first for the fold of
 * Person and Player P2, which went with P3d (docs/design/person-player.md).
 */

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
  /* The same applicant, as a row of its own (C30.12): its key never moves. */
  callApplications: new Set(['applicantId']),
  /* A group invitation's invitee. */
  groupInvitations: new Set(['playerId', 'personId']),
  /* The log of links: the person a line names. `merged` is gone and never named again. */
  playerLinks: new Set(['personId']),
}

function text(row: unknown, key: string): string | undefined {
  if (typeof row !== 'object' || row === null) return undefined
  const value: unknown = Reflect.get(row, key)
  return typeof value === 'string' ? value : undefined
}

/** The group a row belongs to; `undefined` for a row outside any group or an open championship's. */
function groupOfRow(db: Db, name: ResourceName, row: unknown): string | undefined {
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
function putRepointed<Name extends ResourceName>(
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
    /* Its Person, linked or held aside while an erasure waits, is never one of the Players moved. */
    const { id, personId, erasureHold, ...rest } = row
    const moved = repointed(rest, ids, undefined) as typeof rest
    if (JSON.stringify(moved) === JSON.stringify(rest)) continue
    db.put('players', {
      ...moved,
      id,
      ...(personId === undefined ? {} : { personId }),
      ...(erasureHold === undefined ? {} : { erasureHold }),
    })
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
  return dayBothWereThere(db, groupId, a, b) !== undefined
}

/** Where two Players of a group were both there (`meetOnADay`): a pelada, or a championship. */
export type Meeting =
  { kind: 'session'; sessionId: string } | { kind: 'competition'; competitionId: string }

/** A day both Players were there, to name in a refusal and link to; `undefined` if none. */
export function dayBothWereThere(
  db: Db,
  groupId: string,
  a: string,
  b: string,
): Meeting | undefined {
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
  /* A poll that keeps its ballots as rows (C30.11): each row is its poll's, as an array entry is. */
  for (const ballot of db.rows('ballots')) {
    if (groupOfRow(db, 'ballots', ballot) !== groupId) continue
    seen(
      ballot.context.kind === 'session' ? `s:${ballot.context.sessionId}` : `c:${ballot.pollId}`,
      ballot,
    )
  }
  for (const [day, ids] of days) {
    if (ids.size < 2) continue
    const id = day.slice(2)
    if (day.startsWith('s:')) return { kind: 'session', sessionId: id }
    if (day.startsWith('c:')) {
      const poll = db.get('competitionPolls', id)
      if (poll !== undefined) return { kind: 'competition', competitionId: poll.competitionId }
      continue
    }
    const context = db.get('matches', id)?.context
    if (context === undefined) continue
    return context.kind === 'session'
      ? { kind: 'session', sessionId: context.sessionId }
      : { kind: 'competition', competitionId: context.competitionId }
  }
  return undefined
}
