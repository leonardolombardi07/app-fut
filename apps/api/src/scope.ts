import {
  groupAsRead,
  hiredKeeperDays,
  personAsRead,
  playerAsRead,
  readerFrom,
  resourceNames,
  seesRow,
  sessionAsRead,
  shownPhoto,
  type Instant,
  type Reader,
  type ResourceName,
  type Row,
  type RowFacts,
} from '@repo/domain'
import {
  actorFrom,
  listedRows,
  playersOf,
  visibleMembershipsOf,
  visibleRows,
  type Db,
} from '@repo/mocks'
import { scopeOfRow, sessionOfRow } from './typed-store'

/*
 * Who reads what (architecture.md section 10, "Who reads what"): the four
 * read rules of `@repo/domain` `read-rules.ts`, on every request. Every list
 * (`GET /api/v1/{resource}`), every file and the change feed pass through
 * here; this module only gathers the facts the rules ask. The named queries
 * answer the same rules in `@repo/mocks` `queries.ts`; a visitor's reads are
 * `publicRows`.
 */

export type { Reader }

/** What a signed-in person may read, worked out once per request. */
export function readerOf(db: Db, actorId: string): Reader {
  /* An actor with no row reads as themself, in no group. */
  const found = actorFrom(db, actorId)
  const actor = found ?? actorId
  const selves = new Set<string>(found === undefined ? [] : playersOf(db, found))
  selves.add(actor)
  return readerFrom({
    actor,
    selves,
    /* Standing members of live groups only: a visitor Player or one who left is not one. */
    members: visibleMembershipsOf(db),
    links: db.rows('players'),
    days: hiredKeeperDays({
      selves,
      calls: visibleRows(db, 'openCalls'),
      groups: visibleRows(db, 'groups'),
    }),
  })
}

/**
 * The scopes a reader hears of in the change feed: their groups' and
 * `to:<themself>` (an invitation or a membership of theirs), and `day:<session>`
 * for each day opened to them as a hired keeper. Every other scope
 * (a person's row, a venue, an open championship, `*` for groups and open
 * calls) is told to everyone, names of resources only.
 */
export function feedScopes(reader: Reader): string[] {
  return [
    ...[...reader.groups].map((group) => `g:${group}`),
    ...[...reader.selves].map((self) => `to:${self}`),
    ...[...reader.days].map((day) => `day:${day}`),
  ].sort()
}

function lookupIn(db: Db) {
  return (resource: ResourceName, key: string): unknown => db.get(resource, key)
}

/** A row's scope, or null when its parent is gone: nobody but the operator sees an orphan. */
function scopeOf(db: Db, resource: ResourceName, row: unknown): string | null {
  try {
    return scopeOfRow(resource, row, lookupIn(db))
  } catch {
    return null
  }
}

/** Every string a row holds, at any depth: the ids it names. */
function idsIn(value: unknown, into: Set<string>): void {
  if (typeof value === 'string') into.add(value)
  else if (Array.isArray(value)) for (const inner of value) idsIn(inner, into)
  else if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) idsIn(inner, into)
  }
}

/** The resources whose rows name people and groups without being them. */
function naming(resource: ResourceName): boolean {
  return (
    resource !== 'players' &&
    resource !== 'people' &&
    resource !== 'groups' &&
    resource !== 'photos'
  )
}

/**
 * The facts a request's rules ask of the store. `named` (rule 4's cards: the
 * ids the rows the reader sees elsewhere name, the reader's own groups among
 * them) is worked out at most once a request, and only when a list of
 * people, groups or pictures asks.
 */
function factsFor(reader: Reader, db: Db, at: Instant) {
  let named: Set<string> | undefined
  function namedIds(): Set<string> {
    if (named !== undefined) return named
    const ids = new Set<string>([...reader.selves, ...reader.groups])
    named = ids
    /* Their own Players name their groups: one they left, or played a day for, shows its face. */
    for (const self of reader.selves) {
      const group = db.get('players', self)?.groupId
      if (group !== undefined) ids.add(group)
    }
    for (const resource of resourceNames) {
      if (!naming(resource)) continue
      for (const row of visibleRows(db, resource)) {
        if (seesRow(reader, resource, row, factsOf(resource, row))) idsIn(row, ids)
      }
    }
    return ids
  }
  function factsOf(resource: ResourceName, row: unknown): RowFacts {
    return {
      scope: scopeOf(db, resource, row),
      session: sessionOfRow(resource, row, lookupIn(db)),
      named: namedIds,
      /* A linked Player shows its Person's photo (`shownView`), as the list does. */
      shownPhotoOf: (playerId) => {
        const player = db.get('players', playerId)
        const shown = db.get('people', player?.personId ?? playerId) ?? player
        return shown === undefined ? undefined : shownPhoto(shown, at)
      },
      avatarOf: (groupId) => db.get('groups', groupId)?.avatar,
    }
  }
  return factsOf
}

/** The rows of `resource` the reader may see, of those given (already without deleted ones). */
export function visibleTo<Name extends ResourceName>(
  reader: Reader,
  db: Db,
  resource: Name,
  rows: readonly Row<Name>[],
  at: Instant,
): Row<Name>[] {
  const factsOf = factsFor(reader, db, at)
  return rows.filter((row) => seesRow(reader, resource, row, factsOf(resource, row)))
}

/**
 * A list as the reader gets it (`GET /api/v1/{resource}`): the rows they may
 * see, and of those each person and group cut to what they may read of it
 * (`playerAsRead`, `personAsRead`, `groupAsRead`, `sessionAsRead`).
 */
export function listAsRead(reader: Reader, db: Db, resource: ResourceName, at: Instant): unknown[] {
  if (resource === 'players') {
    return visibleTo(reader, db, 'players', listedRows(db, 'players'), at).map((row) =>
      playerAsRead(reader, row, at),
    )
  }
  if (resource === 'people') {
    return visibleTo(reader, db, 'people', listedRows(db, 'people'), at).map((row) =>
      personAsRead(reader, row, at),
    )
  }
  if (resource === 'groups') {
    return visibleTo(reader, db, 'groups', listedRows(db, 'groups'), at).map((row) =>
      groupAsRead(reader, row),
    )
  }
  if (resource === 'sessions') {
    return visibleTo(reader, db, 'sessions', listedRows(db, 'sessions'), at).map((row) =>
      sessionAsRead(reader, row),
    )
  }
  return visibleTo(reader, db, resource, listedRows(db, resource), at)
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
  at: Instant,
): boolean {
  const resource = fileRows[kind]
  const row = db.get(resource, id)
  if (row === undefined) return false
  return visibleTo(reader, db, resource, [row], at).length === 1
}
