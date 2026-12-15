import { createHash } from 'node:crypto'
import {
  channelsOfSubject,
  LedgerEntry,
  positions,
  resourceNames,
  rowKey,
  type ResourceName,
  type Row,
  type SignalChannel,
  type SubjectKey,
  type SubjectLookup,
} from '@repo/domain'
import {
  processedKey,
  subjectWrites,
  wasApplied,
  wroteOf,
  type ApiResponse,
  type Db,
  type Deletion,
  type DeletionKind,
  type MockBackend,
  type WrittenRow,
} from '@repo/mocks'
import { currentRequest, elapsed, note, noteCacheWait, noteLockWait, writeLine } from './context'
import { newEntityId } from './entity-id'
import { scopeWatch } from './scope-watch'
import type { ShadowOutcome } from './shadow'
import { database, text, textOrNull, whole, type Queryable, type Row as Record_ } from './sql'
import {
  EffectChanged,
  Importing,
  Outdated,
  ReplayRefused,
  deletedTable,
  effectDigest,
  filesIn,
  isResource,
  processedTable as processedRows,
  rowShape,
  rules,
  openAreas,
  simulatedChecks,
  StoreUnavailable,
  stored,
  writeLock,
  type Effect,
  type MoneyEffect,
  type ResourceEffect,
  type WriteOptions,
  type Written,
} from './store'
import {
  deletionTables,
  processedTable,
  scopeHeadsTable,
  subjectChangesTable,
  subjectHeadsTable,
  tables,
  type TableSpec,
} from './typed-tables'

/*
 * The typed engine (docs/backend.md, "Typed store"): the same handlers over
 * the same `Db` seam, on tables of their own, with a lock per scope instead
 * of one for every write.
 *
 * - What an instance read is kept here, apart from the rows engine's cache,
 *   and caught up through the change feed's `keys`: only the rows a write
 *   changed are read again, each applied only if newer than the one held.
 * - A command runs on a copy-on-write view of that cache (`Overlay`), under
 *   the global lock shared and the locks of the scopes it writes. A row is
 *   stored only if its version is still the one the handler read; otherwise,
 *   or when it wrote outside the scopes it held, it runs again.
 * - Through this release `store_rows` stays the truth: every write is also
 *   written there, exactly as the rows engine would, in the same transaction.
 */

/** The store serves from the other engine: run the request there. */
export class EngineSwitched extends Error {
  constructor(readonly engine: 'rows' | 'typed') {
    super(`The store is served by the ${engine} engine`)
    this.name = 'EngineSwitched'
  }
}

/** The previous build wrote after this engine last did: take its rows in first. */
export class Behind extends Error {
  constructor() {
    super('The typed tables are behind store_rows')
    this.name = 'TypedBehind'
  }
}

/** Why an attempt is run again. */
export class Again extends Error {
  constructor(
    readonly reason: 'version' | 'scope' | 'unique' | 'deadlock' | 'behind',
    readonly scopes: readonly string[] = [],
  ) {
    super(`run again: ${reason}`)
    this.name = 'Again'
  }
}

export type Entry = {
  /** The row, or `undefined` when it is gone. */
  row: unknown
  /** The row as stored, with sorted keys, to tell whether a write changes it. */
  canonical: string | null
  version: number
  scope: string
  deletion: Deletion | undefined
}

/** Resources, by key. */
const cache = {
  rows: new Map<string, Map<string, Entry>>(),
  /** Every key's scope, to guess a command's locks from the ids it names. */
  scopeOf: new Map<string, string>(),
  seq: 0,
  epoch: undefined as string | undefined,
  anchor: null as string | null,
  /** `store_meta.typed_generation` when this cache was filled. */
  generation: undefined as number | undefined,
  /**
   * The last thing that touched the cache was a catch-up that finished: not a
   * drop (the sync, the move) and not a catch-up that failed halfway. A read
   * answers only from such a cache.
   */
  whole: false,
}

function tableOf(name: string): Map<string, Entry> {
  let table = cache.rows.get(name)
  if (!table) {
    table = new Map()
    cache.rows.set(name, table)
  }
  return table
}

function dropCache(): void {
  cache.rows.clear()
  cache.scopeOf.clear()
  cache.seq = 0
  cache.epoch = undefined
  cache.anchor = null
  cache.generation = undefined
  cache.whole = false
  reader = undefined
}

/**
 * What a write's rows were read from, with the version and scope of each:
 * this instance's cache, or the copy a scoped run asked for
 * (`scoped-runner.ts`). A scoped base throws for a key it never read, so a
 * plan never takes an unread row for an absent one.
 */
export type Base = {
  entry: (resource: string, key: string) => Entry | undefined
  entries: (resource: string) => Iterable<[string, Entry]>
  processed: (commandId: string) => boolean
  /**
   * Before a scan of `entries` that must be whole for one group or person
   * (a group's ledger, a person's Players): a scoped base asks for it, or
   * throws. The cache holds everything and needs no hook.
   */
  whole?: (part: { kind: 'group' | 'person'; id: string }) => void
}

const cacheBase: Base = {
  entry: (resource, key) => cache.rows.get(resource)?.get(key),
  entries: (resource) => cache.rows.get(resource) ?? [],
  /* Applied ids are never held: each write reads its own by key (`appliedBase`). */
  processed: (commandId) => {
    throw new IdsNeeded(commandId)
  },
}

/**
 * Thrown by a base asked whether a command id was applied when that id was
 * not read for this write: the write reads it by key and plans again. The
 * cache never holds the applied ids, which are kept for ever (owner decision
 * 4 of 2026-12-13): reading them all would grow every cold load without end.
 */
export class IdsNeeded extends Error {
  constructor(readonly commandId: string) {
    super(`The applied command id ${commandId} was not read for this write`)
    this.name = 'IdsNeeded'
  }
}

/** The cache's rows, with the applied ids this write read: one it did not read throws `IdsNeeded`. */
export function appliedBase(applied: ReadonlyMap<string, boolean>): Base {
  return {
    ...cacheBase,
    processed(commandId) {
      const found = applied.get(commandId)
      if (found === undefined) throw new IdsNeeded(commandId)
      return found
    },
  }
}

/**
 * The forms an applied id may be stored under: the id, and for a caller's key
 * (`processedKey`, joined by U+001F) the form `pgArray` stored before it was
 * fixed, with `u001f` in its place: stores written by a build before
 * 2026-12-12 that had per-caller ids (previews and local ones; production
 * never ran one, so no migration makes them whole). A lookup asks both.
 */
export function storedForms(commandId: string): string[] {
  return commandId.includes('\u001f')
    ? [commandId, commandId.replaceAll('\u001f', 'u001f')]
    : [commandId]
}

/** The ids in a JSON array of text, as `catchUp` reads them; none for null. */
function appliedIn(json: string | null): string[] {
  if (json === null) return []
  const parsed: unknown = JSON.parse(json)
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
}

/** Whether each of `ids` was applied, in one statement by key, into `applied`. */
export async function lookUpApplied(
  db: Queryable,
  applied: Map<string, boolean>,
  ids: readonly string[],
): Promise<void> {
  const asked = [...new Set(ids)].filter((id) => !applied.has(id))
  if (asked.length === 0) return
  const found = new Set(
    (
      await db.query(
        `SELECT command_id FROM ${processedTable} WHERE command_id = ANY($1::text[])`,
        [pgArray(asked.flatMap(storedForms))],
      )
    ).map((record) => text(record, 'command_id')),
  )
  for (const id of asked)
    applied.set(
      id,
      storedForms(id).some((form) => found.has(form)),
    )
}

/* One request at a time reads or changes the cache; never held while waiting for a lock or writing. */
let last: Promise<void> = Promise.resolve()

/** How long a request waits for the cache before giving up: a stuck holder becomes an error, not a hang. */
const guardTimeoutMs = Number(process.env.STORE_GUARD_TIMEOUT_MS ?? 15_000)

/** Raised when this instance's cache stayed held past `guardTimeoutMs` by something not known to be long. */
export class GuardTimeout extends StoreUnavailable {
  constructor() {
    super('guardTimeout', `The store's cache stayed held for ${String(guardTimeoutMs)} ms`)
    this.name = 'GuardTimeout'
  }
}

/*
 * Work known to hold the guard for long: a cold load of every table, the
 * sync, the move. While one runs, a wait for the guard is not a stuck holder
 * (the timeout waits on), and new requests wait for it before taking a
 * connection, so the pool is not filled with transactions idling meanwhile.
 */
let longWork = 0
let longDone: Promise<void> | undefined
let endLong: (() => void) | undefined

async function asLongWork<Result>(work: () => Promise<Result>): Promise<Result> {
  if (longWork === 0) {
    longDone = new Promise<void>((resolve) => {
      endLong = resolve
    })
  }
  longWork += 1
  try {
    return await work()
  } finally {
    longWork -= 1
    if (longWork === 0) {
      endLong?.()
      longDone = undefined
    }
  }
}

/** Before taking a connection: let long work on this instance finish first. */
async function afterLongWork(): Promise<void> {
  if (longDone !== undefined) await longDone
}

/*
 * The one order, everywhere: a connection (the transaction it runs in) first,
 * then this guard. Never the guard while asking for a connection: with every
 * connection held by writes waiting here, that would wait for good.
 */
function guarded<Result>(work: () => Promise<Result>): Promise<Result> {
  const before = last
  let resolveMine: (() => void) | undefined
  const mine = new Promise<void>((resolve) => {
    resolveMine = resolve
  })
  function release(): void {
    resolveMine?.()
  }
  /* Whoever comes next waits for this one and for everyone before it, even if this one gives up. */
  last = before.then(() => mine)
  const asked = performance.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    function arm(): void {
      timer = setTimeout(() => {
        /* A cold load or a move is slow, not stuck: keep waiting while one runs. */
        if (longWork > 0) arm()
        else reject(new GuardTimeout())
      }, guardTimeoutMs)
    }
    arm()
  })
  return Promise.race([before, timeout]).then(
    async () => {
      clearTimeout(timer)
      noteCacheWait(performance.now() - asked)
      try {
        return await work()
      } finally {
        release()
      }
    },
    (error: unknown) => {
      clearTimeout(timer)
      release()
      writeLine({
        level: 'error',
        event: 'store.guardTimeout',
        requestId: currentRequest()?.requestId,
        waitedMs: Math.round(performance.now() - asked),
      })
      throw error
    },
  )
}

/** JSON with every object's keys sorted: two equal rows give the same text, whatever their order. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) return inner
    return Object.fromEntries(
      Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    )
  })
}

function specOf(resource: ResourceName): TableSpec {
  return tables[resource]
}

/* ------------------------------- Scopes ---------------------------------- */

type Lookup = (resource: ResourceName, key: string) => unknown

function field(row: unknown, name: string): string | undefined {
  if (typeof row !== 'object' || row === null || !(name in row)) return undefined
  const value: unknown = Reflect.get(row, name)
  return typeof value === 'string' ? value : undefined
}

function nested(row: unknown, outer: string, name: string): string | undefined {
  if (typeof row !== 'object' || row === null || !(outer in row)) return undefined
  return field(Reflect.get(row, outer), name)
}

function groupOf(
  lookup: Lookup,
  resource: 'sessions' | 'competitions' | 'media',
  id: string | undefined,
): string {
  const parent = id === undefined ? undefined : lookup(resource, id)
  const group = field(parent, 'groupId')
  if (group !== undefined) return `g:${group}`
  /* A championship run by no group is a scope of its own. */
  if (resource === 'competitions' && parent !== undefined && id !== undefined) return `k:${id}`
  throw new Error(`No group for ${resource} ${String(id)}`)
}

function contextScope(lookup: Lookup, row: unknown): string {
  const session = nested(row, 'context', 'sessionId')
  if (session !== undefined) return groupOf(lookup, 'sessions', session)
  return groupOf(lookup, 'competitions', nested(row, 'context', 'competitionId'))
}

/**
 * Whose a row is: `g:<group>`, `p:<player>`, `v:<venue>` or `c:<club>`. Rows
 * that reach their group through a parent ask `lookup` for it.
 */
export function scopeOfRow(resource: ResourceName, row: unknown, lookup: Lookup): string {
  const spec = specOf(resource)
  function must(value: string | undefined, what: string): string {
    if (value === undefined) throw new Error(`A row of ${resource} has no ${what}`)
    return value
  }
  switch (spec.owner) {
    case 'self':
      return `g:${must(field(row, 'id'), 'id')}`
    case 'group': {
      const group = field(row, 'groupId')
      /* An open championship or league belongs to no group: it is its own scope. */
      if (group === undefined && resource === 'competitions')
        return `k:${must(field(row, 'id'), 'id')}`
      if (group === undefined && resource === 'series') return `s:${must(field(row, 'id'), 'id')}`
      return `g:${must(group, 'groupId')}`
    }
    case 'player': {
      /*
       * A Person, and a Player of today's shape, is its own scope; a Player
       * that says its group (P2's shape) is its group's
       * (docs/design/person-player.md).
       */
      if (resource === 'people') return `p:${must(field(row, 'id'), 'id')}`
      if (resource === 'players') {
        const group = field(row, 'groupId')
        return group === undefined ? `p:${must(field(row, 'id'), 'id')}` : `g:${group}`
      }
      return `p:${must(field(row, 'playerId'), 'player')}`
    }
    case 'venue':
      return `v:${must(resource === 'venues' ? field(row, 'id') : field(row, 'venueId'), 'venue')}`
    case 'club':
      return `c:${must(field(row, 'id'), 'id')}`
    case 'parent':
      break
  }
  if (resource === 'matches' || resource === 'teamDrafts') return contextScope(lookup, row)
  if (resource === 'matchEvents') {
    return contextScope(lookup, lookup('matches', must(field(row, 'matchId'), 'matchId')))
  }
  if (competitionChildren.has(resource)) {
    return groupOf(lookup, 'competitions', field(row, 'competitionId'))
  }
  if (resource === 'mediaNotes') return groupOf(lookup, 'media', field(row, 'mediaId'))
  if (resource === 'mediaFiles') {
    const group = nested(row, 'owner', 'groupId')
    return group === undefined
      ? `v:${must(nested(row, 'owner', 'venueId'), 'owner')}`
      : `g:${group}`
  }
  /* attendances, teams, nextMatches, tallies, polls */
  return groupOf(lookup, 'sessions', field(row, 'sessionId'))
}

/** A day's own rows besides the session itself: they say their session. */
const dayChildren = new Set<string>(['attendances', 'teams', 'nextMatches', 'tallies', 'polls'])

/**
 * The pelada day a day's own row belongs to (the session itself, its matches
 * and their events, its teams, answers, next match and tally), else
 * undefined: what someone hired from outside to play it reads, its polls
 * included
 * (`hiredDays` in `@repo/domain`).
 */
export function sessionOfRow(resource: string, row: unknown, lookup: Lookup): string | undefined {
  if (resource === 'sessions') return field(row, 'id')
  if (dayChildren.has(resource)) return field(row, 'sessionId')
  if (resource === 'matches') return nested(row, 'context', 'sessionId')
  if (resource === 'matchEvents') {
    const match = field(row, 'matchId')
    return match === undefined
      ? undefined
      : nested(lookup('matches', match), 'context', 'sessionId')
  }
  return undefined
}

const competitionChildren = new Set<ResourceName>([
  'rulings',
  'competitionLog',
  'noticesSeen',
  'competitionPolls',
])

function groupIdOf(scope: string): string | null {
  return scope.startsWith('g:') ? scope.slice(2) : null
}

/** A 32-bit lock key for a scope; a collision only makes two scopes wait for each other. */
export function lockKey(scope: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < scope.length; index += 1) {
    hash ^= scope.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash | 0
}

/** An arrival's body as data; a preview has none, and its guess is then empty. */
function parsedOrNull(body: string): unknown {
  if (body === '') return null
  try {
    return JSON.parse(body) as unknown
  } catch {
    return null
  }
}

/**
 * The one scope every address shares: a pelada's or a championship's address
 * and id must be free across every group, case aside, former addresses
 * included (`slugsInUse` in `@repo/mocks`), which no unique index can say.
 * A write that adds such a row or changes an address holds it, so two such
 * writes never run at once and the second sees the first.
 */
export const addressScope = 'a:addresses'

export function changesAddress(resource: string, body: unknown, before: unknown): boolean {
  if (resource !== 'sessions' && resource !== 'competitions') return false
  if (before === undefined) return true
  return (
    canonical([field(body, 'slug'), Reflect.get(Object(body), 'formerSlugs')]) !==
    canonical([field(before, 'slug'), Reflect.get(Object(before), 'formerSlugs')])
  )
}

/** The scopes of the groups and venues an input names by id: the first guess of what a command writes. */
function guessScopes(input: unknown): string[] {
  const found = new Set<string>()
  function walk(value: unknown): void {
    if (typeof value === 'string') {
      const scope = cache.scopeOf.get(value)
      /*
       * A person named in an input is nearly always only named (the payer, a
       * scorer): locking them would make one organizer's writes to two groups
       * wait on each other. A command that does write a person runs again
       * holding them too.
       */
      if (scope !== undefined && !scope.startsWith('p:')) found.add(scope)
    } else if (Array.isArray(value)) {
      for (const inner of value) walk(inner)
    } else if (typeof value === 'object' && value !== null) {
      if ('slug' in value) found.add(addressScope)
      for (const inner of Object.values(value)) walk(inner)
    }
  }
  walk(input)
  return [...found].sort()
}

/* ------------------------------- Catching up ------------------------------ */

type Head = {
  seq: number
  epoch: string
  shape: number
  importing: string | null
  typedSeq: number
  generation: number
  /** Of the applied ids asked for (`catchUp`'s `asked`), those stored. */
  applied: ReadonlySet<string>
}

const deletable = new Map<string, DeletionKind>(
  Object.entries(deletionTables).map(([kind, resource]) => [resource, kind as DeletionKind]),
)

export function deletionOf(resource: string, key: string, record: Record_): Deletion | undefined {
  const kind = deletable.get(resource)
  const by = textOrNull(record, 'deleted_by')
  if (kind === undefined || by === null) return undefined
  const at = record.deleted_at
  const instant = at instanceof Date ? at.toISOString() : new Date(String(at)).toISOString()
  return { kind, id: key, by, at: instant } as Deletion
}

export function columnsOf(resource: string): string {
  return deletable.has(resource)
    ? 'key, version, gone, scope, body::text AS body, deleted_by, deleted_at'
    : 'key, version, gone, scope, body::text AS body'
}

export function tableName(resource: string): string {
  if (!isResource(resource)) throw new Error(`Not a resource: ${resource}`)
  return specOf(resource).table
}

/** Take in rows as stored, each only if newer than the one held. */
function take(resource: string, records: readonly Record_[]): void {
  const held = tableOf(resource)
  for (const record of records) {
    const key = text(record, 'key')
    const version = whole(record, 'version')
    const before = held.get(key)
    if (before !== undefined && before.version >= version) continue
    const gone = record.gone === true
    const body: unknown = JSON.parse(text(record, 'body'))
    const scope = text(record, 'scope')
    held.set(key, {
      row: gone ? undefined : body,
      canonical: gone ? null : canonical(body),
      version,
      scope,
      deletion: deletionOf(resource, key, record),
    })
    cache.scopeOf.set(key, scope)
  }
}

/**
 * How a cold instance reads the whole store: a statement per table ('each',
 * 45 round trips) or all of it in one statement ('one'). They read the same
 * rows (performance review 2026-12-12, finding 1; w25-handlers-move.md, "What
 * else reads the cache"). Neither reads the applied command ids: they are kept
 * for ever and each write reads its own by key (`lookUpApplied`).
 */
export type WholeLoad = 'each' | 'one'

const wholeLoad: WholeLoad = 'each'

/** Every stored row by resource, as a cold instance takes them in. */
export async function readWhole(db: Queryable, way: WholeLoad): Promise<Map<string, Record_[]>> {
  const rows = new Map<string, Record_[]>()
  if (way === 'each') {
    for (const resource of resourceNames) {
      rows.set(
        resource,
        await db.query(`SELECT ${columnsOf(resource)} FROM ${tableName(resource)}`),
      )
    }
    return rows
  }
  /* One part per table, each tagged with its resource. */
  const parts = resourceNames.map(
    (resource) =>
      `SELECT '${resource}' AS resource, key, version, gone, scope, body::text AS body, ${
        deletable.has(resource)
          ? 'deleted_by, deleted_at'
          : 'NULL::text AS deleted_by, NULL::timestamptz AS deleted_at'
      } FROM ${tableName(resource)}`,
  )
  for (const record of await db.query(parts.join('\nUNION ALL '))) {
    const resource = text(record, 'resource')
    let table = rows.get(resource)
    if (table === undefined) rows.set(resource, (table = []))
    table.push(record)
  }
  return rows
}

async function loadAll(db: Queryable): Promise<void> {
  const rows = await readWhole(db, wholeLoad)
  for (const resource of resourceNames) take(resource, rows.get(resource) ?? [])
}

function Keys(encoded: string): [string, string][] {
  const parsed: unknown = JSON.parse(encoded)
  if (!Array.isArray(parsed)) return []
  return parsed.filter(
    (pair): pair is [string, string] =>
      Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string',
  )
}

/**
 * Take in every write since this instance last looked, as the rows engine's
 * `catchUp` does (epoch, a head below what was read, the anchor of the last
 * write read), reading again only the rows the change feed names.
 */
/**
 * Bring the cache up to the head. `asked`: applied command ids a write needs,
 * read by key in the same statement (`applied` in the answer), so a command
 * pays no round trip for them.
 */
async function catchUp(
  db: Queryable,
  allowBehind = false,
  asked: readonly string[] = [],
): Promise<Head> {
  cache.whole = false
  const records = await db.query(
    `SELECT m.seq AS head, m.epoch, m.shape, m.importing, m.engine, m.typed_seq, m.typed_generation,
            (SELECT extract(epoch FROM c.at)::text FROM store_changes c WHERE c.seq = $1::bigint) AS anchor,
            (SELECT extract(epoch FROM c.at)::text FROM store_changes c WHERE c.seq = m.seq) AS top_anchor,
            (SELECT array_to_json(array_agg(p.command_id))::text FROM ${processedTable} p
              WHERE cardinality($2::text[]) > 0 AND p.command_id = ANY($2::text[])) AS applied,
            c.seq, c.keys
     FROM store_meta m
     LEFT JOIN store_changes c ON $1::bigint > 0 AND c.seq > $1::bigint AND c.seq <= m.seq
     WHERE m.id = 1
     ORDER BY c.seq`,
    [cache.seq, pgArray(asked)],
  )
  const [first] = records
  if (!first) throw new Error('The store was not set up')
  const engine = text(first, 'engine')
  if (engine !== 'typed' && !allowBehind) throw new EngineSwitched('rows')
  const head: Head = {
    seq: whole(first, 'head'),
    epoch: text(first, 'epoch'),
    shape: whole(first, 'shape'),
    importing: textOrNull(first, 'importing'),
    typedSeq: whole(first, 'typed_seq'),
    generation: whole(first, 'typed_generation'),
    applied: new Set(appliedIn(textOrNull(first, 'applied'))),
  }
  if (head.typedSeq < head.seq && !allowBehind) throw new Behind()
  /*
   * A write with no keys (the rows engine's, before a sync) cannot be read
   * again row by row: take everything in again, as after a change of generation.
   */
  const unkeyed =
    cache.seq > 0 && records.some((record) => record.seq !== null && record.keys === null)
  if (
    (cache.generation !== undefined && cache.generation !== head.generation) ||
    unkeyed ||
    (cache.epoch !== undefined && cache.epoch !== head.epoch) ||
    head.seq < cache.seq ||
    (cache.seq > 0 && textOrNull(first, 'anchor') !== cache.anchor)
  ) {
    dropCache()
    return await catchUp(db, allowBehind, asked)
  }
  if (cache.seq === 0 && head.seq > 0) {
    await asLongWork(() => loadAll(db))
  } else {
    const wanted = new Map<string, Set<string>>()
    for (const record of records) {
      const keys = textOrNull(record, 'keys')
      if (record.seq === null || keys === null) continue
      for (const [resource, key] of Keys(keys)) {
        /* Applied ids are read by key when a write asks (`appliedBase`), never kept. */
        if (resource === processedRows) continue
        let set = wanted.get(resource)
        if (!set) wanted.set(resource, (set = new Set()))
        set.add(key)
      }
    }
    for (const [resource, keys] of wanted) {
      take(
        resource,
        await db.query(
          `SELECT ${columnsOf(resource)} FROM ${tableName(resource)} WHERE key = ANY($1::text[])`,
          [`{${[...keys].map((key) => JSON.stringify(key)).join(',')}}`],
        ),
      )
    }
  }
  cache.epoch = head.epoch
  cache.seq = head.seq
  cache.anchor = textOrNull(first, 'top_anchor')
  cache.generation = head.generation
  cache.whole = true
  return head
}

/* ------------------------------- The overlay ------------------------------ */

type Put = { row: unknown } | { gone: true }

/** A copy-on-write view of a base (the cache, by default): only what a handler puts or removes is its own. */
export class Overlay {
  readonly puts = new Map<string, Map<string, Put>>()
  readonly processed = new Set<string>()
  readonly deletions = new Map<string, Deletion | null>()

  constructor(readonly base: Base = cacheBase) {}

  private own(resource: string): Map<string, Put> {
    let table = this.puts.get(resource)
    if (!table) this.puts.set(resource, (table = new Map<string, Put>()))
    return table
  }

  get(resource: string, key: string): unknown {
    const put = this.puts.get(resource)?.get(key)
    if (put !== undefined) return 'row' in put ? put.row : undefined
    return this.base.entry(resource, key)?.row
  }

  rows(resource: string): unknown[] {
    const own = this.puts.get(resource)
    const result: unknown[] = []
    for (const [key, entry] of this.base.entries(resource)) {
      if (own?.has(key) || entry.row === undefined) continue
      result.push(entry.row)
    }
    for (const put of own?.values() ?? []) if ('row' in put) result.push(put.row)
    return result
  }

  deletion(kind: DeletionKind, id: string): Deletion | undefined {
    const mine = this.deletions.get(`${kind}:${id}`)
    if (mine !== undefined) return mine ?? undefined
    return this.base.entry(deletionTables[kind], id)?.deletion
  }

  db(): Db {
    const view: Db = {
      rows: <Name extends ResourceName>(name: Name) => this.rows(name) as Row<Name>[],
      get: <Name extends ResourceName>(name: Name, key: string) =>
        this.get(name, key) as Row<Name> | undefined,
      put: (name, row) => {
        this.own(name).set(rowKey(name, row), { row })
      },
      remove: (name, key) => {
        this.own(name).set(key, { gone: true })
      },
      wasProcessed: (commandId) => this.base.processed(commandId) || this.processed.has(commandId),
      markProcessed: (commandId) => {
        this.processed.add(commandId)
      },
      deletions: () => {
        const all: Deletion[] = []
        for (const [kind, resource] of Object.entries(deletionTables)) {
          for (const [id, entry] of this.base.entries(resource)) {
            const mine = this.deletions.get(`${kind}:${id}`)
            const deletion = mine === undefined ? entry.deletion : (mine ?? undefined)
            if (deletion !== undefined) all.push(deletion)
          }
        }
        for (const [key, deletion] of this.deletions) {
          const [kind = '', id = ''] = key.split(/:(.*)/s)
          const resource = deletionTables[kind as DeletionKind]
          if (deletion !== null && this.base.entry(resource, id) === undefined) all.push(deletion)
        }
        return all
      },
      deletion: (kind, id) => this.deletion(kind, id),
      markDeleted: (deletion) => {
        this.deletions.set(`${deletion.kind}:${deletion.id}`, deletion)
      },
      unmarkDeleted: (kind, id) => {
        this.deletions.set(`${kind}:${id}`, null)
      },
      sync() {
        /* `catchUp` took everything in. */
      },
      commit() {
        /* The write stores the difference. */
      },
    }
    return view
  }
}

/* ------------------------------- Changes ---------------------------------- */

/** One row to store: its body (or gone), its tombstone, the version it was read at. */
type RowWrite = {
  resource: string
  key: string
  /** `undefined`: the body is unchanged (only the tombstone moves). */
  body: unknown
  gone: boolean
  /** The contract's text of the row, for `store_rows`: what the rows engine would store. */
  data: string | null
  scope: string
  /**
   * The scope the row leaves, when the write moves it to another: that
   * scope changes too, so it is locked and its head moves (a copy of it must
   * not keep the row).
   */
  left?: string
  /** 0: the key was never stored. */
  version: number
  deletion?: { by: string; at: string } | null
}

/** The stored scopes a write changes: its own, and the one it moves the row out of. */
function scopesOfWrite(write: RowWrite): string[] {
  return write.left === undefined ? [write.scope] : [write.scope, write.left]
}

/** What a write does to the subjects, and the rows as written, for `wrote`. */
type SubjectPlan = ReturnType<typeof subjectWrites> & {
  after: Map<string, unknown>
  channels: Map<SubjectKey, SignalChannel[]>
}

export type Plan = {
  writes: RowWrite[]
  processed: string[]
  /** `store_rows` exactly as the rows engine would write it. */
  mirror: { r: string; k: string; d: string | null }[]
  keys: [string, string][]
  scopes: string[]
  /** Who the change feed tells: the scopes, and readers outside them (`audienceOf`). */
  audience: string[]
  changed: ResourceName[]
  subjects: SubjectPlan
}

/** A lookup for placing rows into subjects, over what a write sees. */
function subjectLookup(
  get: (resource: ResourceName, key: string) => unknown,
  base: Base,
): SubjectLookup {
  return {
    get: ((name: ResourceName, key: string) => get(name, key)) as SubjectLookup['get'],
    playersOfPerson(personId) {
      base.whole?.({ kind: 'person', id: personId })
      const found: Row<'players'>[] = []
      for (const [, entry] of base.entries('players')) {
        const row = get('players', field(entry.row, 'id') ?? '') as Row<'players'> | undefined
        if (row?.personId === personId) found.push(row)
      }
      return found
    },
  }
}

/**
 * Readers of a row outside its own scope (scope.ts), as it was before the
 * write as well as after: a group's row is read by people a row names, and
 * an open call, a group's own row since C21.21, is still asked about by
 * anyone looking for a game or answering one through the queries (`myCalls`,
 * `discoverFeed`), which a change to `openCalls` asks again, and by the
 * release before, which reads the list (`*`, told to everyone; a deleted
 * group's members no longer read its scope, so they hear of it this way); an
 * invitation by the person invited; a membership by its person, who after a
 * removal is no longer in the group the row belongs to, and a line of the log
 * of links by the person it names, for the same reason after an unlink. Tombstones count too.
 * The feed tells these, or their screens would keep what is gone. A person is
 * named `to:<player>`, told to that reader only (`feedScopes`), not `p:`,
 * which is a row's scope and told to everyone. A day's own row is also told
 * as `day:<session>`, to a goalkeeper from outside it is opened to.
 */
function audienceOf(resource: string, row: unknown, lookup: Lookup): string[] {
  if (resource === 'groups' || resource === 'openCalls') return ['*']
  if (resource === 'groupInvitations') {
    const person = field(row, 'playerId')
    return person === undefined ? [] : [`to:${person}`]
  }
  /* A line of the log of links, to the person it names: an unlinked person is no longer in the group. */
  if (resource === 'playerLinks') {
    const person = field(row, 'personId')
    return person === undefined ? [] : [`to:${person}`]
  }
  const day = sessionOfRow(resource, row, lookup)
  return day === undefined ? [] : [`day:${day}`]
}

function lookupThrough(overlay: Overlay): Lookup {
  return (resource, key) => overlay.get(resource, key)
}

export function changesOf(overlay: Overlay): Plan {
  const { base } = overlay
  const lookup = lookupThrough(overlay)
  const writes = new Map<string, RowWrite>()
  const mirror: Plan['mirror'] = []
  const audience = new Set<string>()
  let addresses = false
  for (const [resource, puts] of overlay.puts) {
    for (const [key, put] of puts) {
      const entry = base.entry(resource, key)
      for (const reader of audienceOf(resource, 'row' in put ? put.row : entry?.row, lookup))
        audience.add(reader)
      if ('gone' in put) {
        if (entry?.row === undefined) continue
        writes.set(`${resource}\u0000${key}`, {
          resource,
          key,
          body: undefined,
          gone: true,
          data: null,
          scope: entry.scope,
          version: entry.version,
        })
        mirror.push({ r: resource, k: key, d: null })
        continue
      }
      const data = stored(resource, put.row)
      const body: unknown = JSON.parse(data)
      const text_ = canonical(body)
      if (entry?.canonical === text_) continue
      if (changesAddress(resource, body, entry?.row)) addresses = true
      const scope = isResource(resource) ? scopeOfRow(resource, body, lookup) : ''
      writes.set(`${resource}\u0000${key}`, {
        resource,
        key,
        body,
        gone: false,
        data,
        scope,
        ...(entry !== undefined && entry.scope !== scope ? { left: entry.scope } : {}),
        version: entry?.version ?? 0,
      })
      mirror.push({ r: resource, k: key, d: data })
    }
  }
  for (const [name, deletion] of overlay.deletions) {
    const [kind = '', id = ''] = name.split(/:(.*)/s)
    const resource = deletionTables[kind as DeletionKind]
    const entry = base.entry(resource, id)
    const before = entry?.deletion
    for (const reader of audienceOf(resource, entry?.row, lookup)) audience.add(reader)
    if (
      (before === undefined && deletion === null) ||
      (before !== undefined && deletion !== null && canonical(before) === canonical(deletion))
    )
      continue
    const tag = `${resource}\u0000${id}`
    const write = writes.get(tag)
    const tombstone = deletion === null ? null : { by: deletion.by, at: deletion.at }
    if (write) write.deletion = tombstone
    else {
      if (entry === undefined)
        throw new Error(`A tombstone for ${resource} ${id}, which is not stored`)
      writes.set(tag, {
        resource,
        key: id,
        body: undefined,
        gone: entry.row === undefined,
        data: null,
        scope: entry.scope,
        version: entry.version,
        deletion: tombstone,
      })
    }
    mirror.push({
      r: deletedTable,
      k: name,
      d: deletion === null ? null : JSON.stringify(deletion),
    })
  }
  const processed = [...overlay.processed].filter((id) => !base.processed(id))
  for (const id of processed) mirror.push({ r: processedRows, k: id, d: JSON.stringify({}) })
  const sorted = [...writes.values()].sort((a, b) =>
    a.resource === b.resource ? (a.key < b.key ? -1 : 1) : a.resource < b.resource ? -1 : 1,
  )
  const keys: [string, string][] = [
    ...sorted.map((write): [string, string] => [write.resource, write.key]),
    ...processed.map((id): [string, string] => [processedRows, id]),
  ]
  const changed = [
    ...new Set(
      sorted
        .map((write) => write.resource)
        .filter((name): name is ResourceName => isResource(name)),
    ),
  ]
  return {
    writes: sorted,
    subjects: subjectPlanOf(sorted, lookup, base),
    processed,
    mirror,
    keys,
    scopes: [
      ...new Set([...sorted.flatMap(scopesOfWrite), ...(addresses ? [addressScope] : [])]),
    ].sort(),
    /* A row that moves is told to the scope it leaves too: a copy or a screen of that scope must drop it. */
    audience: [...new Set([...sorted.flatMap(scopesOfWrite), ...audience])].sort(),
    changed,
  }
}

/**
 * Each row a write changes, as it was and as it is for a reader (a row under
 * its own tombstone is not there), placed into subjects
 * (`subjectWrites`, shared with the mock).
 */
function subjectPlanOf(
  writes: readonly RowWrite[],
  lookup: (resource: ResourceName, key: string) => unknown,
  base: Base,
): SubjectPlan {
  const written: WrittenRow[] = []
  const after = new Map<string, unknown>()
  for (const write of writes) {
    if (!isResource(write.resource)) continue
    const entry = base.entry(write.resource, write.key)
    const before = entry?.deletion === undefined ? entry?.row : undefined
    const deleted =
      write.deletion === undefined ? entry?.deletion !== undefined : write.deletion !== null
    const now = deleted || write.gone ? undefined : (write.body ?? entry?.row)
    if (canonical(before) === canonical(now)) continue
    written.push({ resource: write.resource, key: write.key, before, after: now })
    after.set(`${write.resource}\u0000${write.key}`, now)
  }
  const placing = subjectLookup(lookup, base)
  const placed = subjectWrites(written, placing)
  /* Where each moved subject's signal goes, read while the write's rows are at hand. */
  const channels = new Map<SubjectKey, SignalChannel[]>(
    placed.moved.map((subject) => [subject, channelsOfSubject(subject, placing)]),
  )
  return { ...placed, after, channels }
}

/**
 * Move the versions of the subjects a write touched and log what it did to
 * each (docs/design/data-loading.md section 4), in the write's transaction
 * after it took the head, so versions commit in order. Answers what each
 * subject's version was before, for `wrote`.
 */
/**
 * The write's change-feed entry and its subject log, in one statement: both
 * come after the head, which every write in the store waits behind until the
 * commit, so each statement here is a round trip added to that wait.
 * Answers each moved subject's version before this write.
 */
async function recordChanges(
  tx: Queryable,
  seq: number,
  change: { origin: string | null; resources: string; keys: string; audience: string },
  plan: SubjectPlan,
  scopes: readonly string[],
): Promise<Map<string, number>> {
  const before = new Map<string, number>()
  const log = [
    ...plan.entries.map((entry) => ({
      s: entry.subject,
      r: entry.resource,
      k: entry.key,
      g: entry.gone,
    })),
    ...plan.directory.map((entry) => ({
      s: directorySubject,
      r: entry.resource,
      k: entry.key,
      g: entry.gone,
    })),
  ]
  const old = await tx.query(
    `WITH changes AS (
            INSERT INTO store_changes (seq, origin, resources, keys, scopes)
            VALUES ($2::bigint, $4, $5, $6, $7::text[])),
          scopes AS (
            INSERT INTO ${scopeHeadsTable} (scope, seq) SELECT unnest($8::text[]), $2::bigint
            ON CONFLICT (scope) DO UPDATE SET seq = EXCLUDED.seq),
          old AS (SELECT subject, version FROM ${subjectHeadsTable} WHERE subject = ANY($1::text[])),
          heads AS (
            INSERT INTO ${subjectHeadsTable} (subject, version) SELECT unnest($1::text[]), $2::bigint
            ON CONFLICT (subject) DO UPDATE SET version = EXCLUDED.version),
          log AS (
            INSERT INTO ${subjectChangesTable} (subject, seq, resource, key, gone)
            SELECT x.s, $2::bigint, x.r, x.k, x.g
            FROM json_to_recordset(($3::text)::json) AS x(s text, r text, k text, g boolean))
     SELECT subject, version FROM old`,
    [
      pgArray(plan.moved),
      seq,
      JSON.stringify(log),
      change.origin,
      change.resources,
      change.keys,
      change.audience,
      pgArray(scopes),
    ],
  )
  for (const row of old) before.set(text(row, 'subject'), whole(row, 'version'))
  return before
}

/** Where the directory's changes are logged: told to every "since" read. */
export const directorySubject = 'directory'

/* ------------------------------- Effects --------------------------------- */

function ledgerOf(rows: readonly unknown[], groupId: string): LedgerEntry[] {
  const entries: LedgerEntry[] = []
  for (const row of rows) {
    const entry = LedgerEntry.safeParse(row)
    if (entry.success && entry.data.groupId === groupId) entries.push(entry.data)
  }
  return entries
}

export function effectOf(plan: Plan, overlay: Overlay, ids: number): Effect {
  const { base } = overlay
  const byResource = new Map<ResourceName, ResourceEffect>()
  let deleted = 0
  let restored = 0
  let rows = 0
  const added = new Map<string, MoneyEffect['entries']>()
  for (const write of plan.writes) {
    if (write.deletion !== undefined) {
      if (write.deletion === null) restored += 1
      else if (base.entry(write.resource, write.key)?.deletion === undefined) deleted += 1
    }
    if (!isResource(write.resource) || (write.body === undefined && !write.gone)) continue
    rows += 1
    const counts = byResource.get(write.resource) ?? {
      resource: write.resource,
      created: 0,
      changed: 0,
      removed: 0,
    }
    const existed = base.entry(write.resource, write.key)?.row !== undefined
    if (write.gone) counts.removed += 1
    else if (existed) counts.changed += 1
    else counts.created += 1
    byResource.set(write.resource, counts)
    if (write.resource === 'ledger' && !write.gone) {
      const entry = LedgerEntry.safeParse(write.body)
      if (entry.success) {
        const { id, kind, groupId } = entry.data
        const amount = entry.data.kind === 'reversal' ? null : entry.data.amount
        added.set(groupId, [...(added.get(groupId) ?? []), { id, kind, amount }])
      }
    }
  }
  for (const groupId of added.keys()) base.whole?.({ kind: 'group', id: groupId })
  const before = [...base.entries('ledger')].map(([, entry]) => entry.row)
  const after = overlay.rows('ledger')
  const money = [...added].map(([groupId, entries]) => {
    const was = positions(ledgerOf(before, groupId))
    const is = positions(ledgerOf(after, groupId))
    const parties = [...new Set([...was.keys(), ...is.keys()])].sort()
    return {
      groupId,
      entries,
      positions: parties
        .map((party) => {
          const from = was.get(party) ?? 0
          const to = is.get(party) ?? 0
          return { party, before: from, after: to, change: to - from }
        })
        .filter((position) => position.change !== 0),
    }
  })
  return {
    resources: [...byResource.values()].sort((a, b) => a.resource.localeCompare(b.resource)),
    rows,
    deleted,
    restored,
    money,
    ids,
  }
}

/* ------------------------------- Storing ---------------------------------- */

/**
 * A Postgres array literal: each element quoted, with only `"` and `\` escaped,
 * as Postgres reads one. Not `JSON.stringify`, whose `\u001f` for a control
 * character reads back as `u001f`: that stored every caller's applied id
 * (`processedKey`) mangled before 2026-12-12 (`storedForms` still finds those).
 */
export function pgArray(values: readonly string[]): string {
  return `{${values.map((value) => `"${value.replace(/["\\]/g, (mark) => `\\${mark}`)}"`).join(',')}}`
}

function writesGroupId(resource: string): boolean {
  if (!isResource(resource)) return false
  return !(specOf(resource).derived ?? []).some((column) => column.column === 'group_id')
}

/**
 * Store a plan's rows, each only if its version is the one read (an insert
 * only if the key is free). Rows of one table in one statement, tables in
 * name order, keys sorted: every writer takes row locks in the same order.
 */
async function storeRows(tx: Queryable, writes: readonly RowWrite[]): Promise<void> {
  const byTable = new Map<string, RowWrite[]>()
  for (const write of writes) {
    const list = byTable.get(write.resource) ?? []
    list.push(write)
    byTable.set(write.resource, list)
  }
  for (const [resource, list] of byTable) {
    const table = tableName(resource)
    const withGroup = writesGroupId(resource)
    const tombstones = deletable.has(resource)
    const inserts = list.filter((write) => write.version === 0)
    const updates = list.filter((write) => write.version > 0)
    if (inserts.length > 0) {
      const stored_ = await tx.query(
        `INSERT INTO ${table} (key, scope, body${withGroup ? ', group_id' : ''}${tombstones ? ', deleted_by, deleted_at' : ''})
         SELECT x.k, x.s, (x.b)::jsonb${withGroup ? ', x.g' : ''}${tombstones ? ', x.db, x.da::timestamptz' : ''}
         FROM json_to_recordset(($1::text)::json) AS x(k text, s text, b text, g text, db text, da text)
         ON CONFLICT (key) DO NOTHING RETURNING key`,
        [
          JSON.stringify(
            inserts.map((write) => ({
              k: write.key,
              s: write.scope,
              b: write.data,
              g: groupIdOf(write.scope),
              db: write.deletion?.by ?? null,
              da: write.deletion?.at ?? null,
            })),
          ),
        ],
      )
      if (stored_.length !== inserts.length) throw new Again('version')
    }
    if (updates.length > 0) {
      const stored_ = await tx.query(
        `UPDATE ${table} AS t
         SET body = COALESCE((x.b)::jsonb, t.body), scope = x.s, gone = x.gone,
             version = t.version + 1${withGroup ? ', group_id = x.g' : ''}${
               tombstones
                 ? `, deleted_by = CASE WHEN x.dt THEN x.db ELSE t.deleted_by END,
                    deleted_at = CASE WHEN x.dt THEN x.da::timestamptz ELSE t.deleted_at END`
                 : ''
             }
         FROM json_to_recordset(($1::text)::json) AS x(k text, v integer, s text, b text, g text, gone boolean, dt boolean, db text, da text)
         WHERE t.key = x.k AND t.version = x.v
         RETURNING t.key`,
        [
          JSON.stringify(
            updates.map((write) => ({
              k: write.key,
              v: write.version,
              s: write.scope,
              b: write.body === undefined ? null : write.data,
              g: groupIdOf(write.scope),
              gone: write.gone,
              dt: write.deletion !== undefined,
              db: write.deletion?.by ?? null,
              da: write.deletion?.at ?? null,
            })),
          ),
        ],
      )
      if (stored_.length !== updates.length) throw new Again('version')
    }
  }
}

export function sqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const code: unknown = 'code' in error ? error.code : undefined
  return typeof code === 'string' ? code : undefined
}

export async function takeLocks(
  tx: Queryable,
  exclusive: boolean,
  scopes: readonly string[],
): Promise<{ global: number; scopes: number }> {
  const started = performance.now()
  await tx.query(
    exclusive
      ? 'SELECT pg_advisory_xact_lock($1::bigint)'
      : 'SELECT pg_advisory_xact_lock_shared($1::bigint)',
    [writeLock],
  )
  const global = performance.now() - started
  if (!exclusive && scopes.length > 0) {
    /* Sorted, one statement: every writer asks in the same order. */
    await tx.query(
      `SELECT pg_advisory_xact_lock(1, k) FROM unnest($1::integer[]) WITH ORDINALITY AS l(k, n) ORDER BY n`,
      [`{${[...new Set(scopes.map(lockKey))].join(',')}}`],
    )
  }
  return { global, scopes: performance.now() - started - global }
}

/* ------------------------------- Writing ---------------------------------- */

export const maxAttempts = 4

/*
 * The commands that may join two Players of a group into one (Person and
 * Player, design section 3.5): the kept Player takes over the other's rows,
 * history included, so the append-only tables are rewritten. Their handlers
 * check who may and when; nothing else passes the guard.
 */
const joining: ReadonlySet<string> = new Set([
  'mergePlayers',
  /* Forgetting a Player renames the Players joined into it in the log of links. */
  'forgetPlayer',
  'linkPlayer',
  'answerGroupInvitation',
])

/**
 * The typed engine's `write` (see `write` in `store.ts`, whose contract it
 * keeps): run `work` on a view of what this instance read, holding the locks
 * of the scopes it writes, and store the difference; run it again when it
 * wrote outside them or a row changed meanwhile.
 */
export async function typedWrite(
  origin: string | null,
  options: WriteOptions,
  work: (
    backend: MockBackend,
    db: Db,
    publish: (names: readonly ResourceName[]) => void,
  ) => ApiResponse | Promise<ApiResponse>,
): Promise<Written> {
  const { arrival, upgrade, replay, dryRun } = options
  const { createMockBackend } = await rules()
  /* Operator changes, upgrades and replays hold everything: they are rare and touch anything. */
  let exclusive = upgrade !== undefined || arrival === undefined || replay !== undefined
  let held: string[] = arrival === undefined ? [] : guessScopes(parsedOrNull(arrival.body))
  const reasons: string[] = []
  let waited = { global: 0, scopes: 0, head: 0 }
  for (let attempt = 1; ; attempt += 1) {
    if (attempt >= 3) exclusive = true
    const written: Omit<Written, 'response'> = {
      seq: 0,
      rows: 0,
      skipped: false,
      made: 0,
      repeated: false,
      effect: undefined,
      head: 0,
      wrote: [],
      signals: [],
    }
    /** This attempt's shadow, kept once its write commits. */
    let shadowed: ShadowOutcome | undefined
    try {
      await afterLongWork()
      const response = await database().transaction(async (tx) => {
        const locks = await takeLocks(tx, exclusive, held)
        waited = {
          ...waited,
          global: waited.global + locks.global,
          scopes: waited.scopes + locks.scopes,
        }
        noteLockWait(locks.global + locks.scopes)
        const planned = await guarded(async () => {
          /* The applied ids this write asks about, read by key with the head (`appliedBase`). */
          const asked =
            arrival === undefined
              ? []
              : [processedKey(arrival.actor, arrival.commandId), arrival.commandId]
          const head = await catchUp(tx, false, asked.flatMap(storedForms))
          const applied = new Map<string, boolean>(
            asked.map((id) => [id, storedForms(id).some((form) => head.applied.has(form))]),
          )
          written.head = cache.seq
          if (head.shape > rowShape.reads) throw new Outdated(head.shape)
          if (head.importing !== null) throw new Importing()
          if (head.epoch === replay?.lostEpoch) {
            throw new ReplayRefused(
              'sameEpoch',
              'This store still has the epoch of the store the commands were read from: change the epoch first (backend.mjs epoch), straight after the restore',
            )
          }
          if (upgrade !== undefined) {
            const [done] = await tx.query('SELECT 1 AS done FROM store_upgrades WHERE name = $1', [
              upgrade,
            ])
            if (done) {
              written.skipped = true
              return { kind: 'answered' as const, response: { status: 204 } satisfies ApiResponse }
            }
          }
          for (;;) {
            try {
              const overlay = new Overlay(appliedBase(applied))
              const db = overlay.db()
              const repeated =
                arrival !== undefined && wasApplied(db, arrival.actor, arrival.commandId)
              written.repeated = repeated
              const changed = new Set<ResourceName>()
              const minted: string[] = []
              const at = replay?.at ?? new Date()
              function publish(names: readonly ResourceName[]): void {
                for (const name of names) changed.add(name)
              }
              const backend = createMockBackend({
                db,
                now: () => at,
                newId() {
                  const id = replay?.minted[minted.length] ?? newEntityId()
                  minted.push(id)
                  return id
                },
                signals: { publish },
                files: filesIn(tx),
                simulatedChecks: simulatedChecks(),
                open: openAreas(),
                scopeGuard: scopeWatch,
              })
              const response = await work(backend, db, publish)
              if (response.status !== 204)
                return { kind: 'answered' as const, response, at, minted }
              written.made = minted.length
              if (replay !== undefined && !repeated && minted.length !== replay.minted.length) {
                throw new ReplayRefused(
                  'idMismatch',
                  `The command asked for ${String(minted.length)} ids and the log has ${String(replay.minted.length)}: the rules changed since it was applied`,
                )
              }
              const plan = changesOf(overlay)
              written.effect = effectOf(plan, overlay, minted.length)
              if (!exclusive) {
                const outside = plan.scopes.filter((scope) => !held.includes(scope))
                if (outside.length > 0) throw new Again('scope', outside)
              }
              return { kind: 'planned' as const, response, plan, changed, minted, at }
            } catch (error) {
              /* An id this write had not read: read it, and plan again from nothing. */
              if (!(error instanceof IdsNeeded)) throw error
              await lookUpApplied(tx, applied, [error.commandId])
            }
          }
        })
        const { response } = planned
        /* Step 6: the scoped runner plans the same arrival beside it, storing nothing (`shadow.ts`). */
        if (
          arrival !== undefined &&
          upgrade === undefined &&
          replay === undefined &&
          !dryRun &&
          'at' in planned
        ) {
          const shadow = await import('./shadow')
          if (shadow.shadowOn()) {
            shadowed = await shadow.runShadow(tx, arrival, {
              response,
              repeated: written.repeated,
              planned: planned.kind === 'planned' ? planned : undefined,
              effect: planned.kind === 'planned' ? written.effect : undefined,
              at: planned.at,
              minted: planned.minted ?? [],
            })
          }
        }
        if (planned.kind === 'answered' || dryRun) return response
        await storePlan(tx, origin, options, planned, written, (ms) => {
          waited = { ...waited, head: waited.head + ms }
        })
        return response
      })
      if (shadowed !== undefined) await (await import('./shadow')).recordShadow(shadowed)
      note({
        engine: 'typed',
        scopes: exclusive ? ['*'] : held,
        lockWaitGlobalMs: Math.round(waited.global),
        lockWaitScopesMs: Math.round(waited.scopes),
        headWaitMs: Math.round(waited.head),
        attempts: attempt,
        ...(reasons.length > 0 ? { retried: reasons.join(',') } : {}),
        ...(written.rows > 0 ? { changeSeq: written.seq, rowsChanged: written.rows } : {}),
      })
      return { response, ...written }
    } catch (error) {
      if (attempt >= maxAttempts) throw error
      if (error instanceof Again) {
        reasons.push(error.reason)
        if (error.reason === 'behind') await syncTyped()
        held = [...new Set([...held, ...error.scopes])].sort()
        continue
      }
      if (error instanceof Behind) {
        reasons.push('behind')
        await syncTyped()
        continue
      }
      const state = sqlState(error)
      if (state === '40P01' || state === '40001') {
        reasons.push('deadlock')
        continue
      }
      if (state === '23505') {
        reasons.push('unique')
        continue
      }
      throw error
    }
  }
}

/** What a write planned: the rows, the resources it changed, the ids it made, its clock. */
export type Planned = {
  plan: Plan
  changed: ReadonlySet<ResourceName>
  minted: readonly string[]
  at: Date
}

/**
 * Store a planned write in `tx`, which holds its locks: the rows (each only
 * if its version is still the one read), the command id, the head, the
 * mirror in `store_rows`, the change feed, subjects and scope heads, and
 * the command's log line. Shared by the typed engine's write and the scoped
 * runner (`scoped-runner.ts`). Throws `Again` when a row or the head moved;
 * fills `written`.
 */
export async function storePlan(
  tx: Queryable,
  origin: string | null,
  options: WriteOptions,
  planned: Planned,
  written: Omit<Written, 'response'>,
  /** Told how long the write waited for the head, as soon as it has it. */
  onHeadWait: (ms: number) => void,
): Promise<void> {
  const { arrival, upgrade, confirmed } = options
  const { plan, changed, minted, at } = planned
  const request = currentRequest()
  if (confirmed !== undefined && !written.repeated && written.effect !== undefined) {
    if (effectDigest(written.effect) !== confirmed.effect) throw new EffectChanged()
  }
  if (plan.writes.length === 0 && plan.processed.length === 0) {
    if (upgrade !== undefined) {
      await tx.query('INSERT INTO store_upgrades (name) VALUES ($1)', [upgrade])
    }
    return
  }
  if (upgrade !== undefined) await tx.query(`SET LOCAL app.rewrite = 'upgrade'`)
  else if (arrival !== undefined && joining.has(arrival.name)) {
    await tx.query(`SET LOCAL app.rewrite = 'merge'`)
  }
  await storeRows(tx, plan.writes)
  if (plan.processed.length > 0) {
    const taken = await tx.query(
      `INSERT INTO ${processedTable} (command_id) SELECT unnest($1::text[])
       ON CONFLICT (command_id) DO NOTHING RETURNING command_id`,
      [pgArray(plan.processed)],
    )
    if (taken.length !== plan.processed.length) throw new Again('version')
  }
  /* The tail: the head last, so two scopes wait on each other only from here to the commit. */
  const tail = performance.now()
  const [moved] = await tx.query(
    /*
     * The subject log is whole up to `subjects_seq`. Anything that moved
     * the head without logging (the previous build during a release or
     * after a rollback, the rows engine) leaves it behind: everything up
     * to here is then read whole, by raising the floor to it.
     */
    `UPDATE store_meta SET seq = seq + 1, typed_seq = seq + 1, shape = GREATEST(shape, $1::integer),
       subjects_floor = CASE WHEN subjects_seq = seq THEN subjects_floor
                             ELSE GREATEST(subjects_floor, seq) END,
       subjects_seq = seq + 1,
       scopes_floor = CASE WHEN scopes_seq = seq THEN scopes_floor
                           ELSE GREATEST(scopes_floor, seq) END,
       scopes_seq = seq + 1
     WHERE id = 1 AND typed_seq = seq AND engine = 'typed' RETURNING seq, subjects_floor`,
    [rowShape.writes],
  )
  onHeadWait(performance.now() - tail)
  if (!moved) throw new Again('behind')
  const seq = whole(moved, 'seq')
  written.seq = seq
  written.rows = plan.writes.length
  await tx.query(
    `INSERT INTO store_rows (resource, key, data, gone, seq)
     SELECT x.r, x.k, x.d, x.d IS NULL, $2::bigint
     FROM json_to_recordset(($1::text)::json) AS x(r text, k text, d text)
     ON CONFLICT (resource, key)
     DO UPDATE SET data = EXCLUDED.data, gone = EXCLUDED.gone, seq = EXCLUDED.seq`,
    [JSON.stringify(plan.mirror), seq],
  )
  const heads = await recordChanges(
    tx,
    seq,
    {
      origin,
      resources: JSON.stringify([...changed]),
      keys: JSON.stringify(plan.keys),
      audience: pgArray(plan.audience),
    },
    plan.subjects,
    [...new Set(plan.writes.flatMap(scopesOfWrite))],
  )
  /* A subject's version is never below the floor: as a read reports it. */
  const floor = whole(moved, 'subjects_floor')
  const from = new Map(
    plan.subjects.moved.map((subject) => [subject, Math.max(heads.get(subject) ?? 0, floor)]),
  )
  written.wrote = wroteOf(plan.subjects.entries, plan.subjects.moved, from, seq, (resource, key) =>
    plan.subjects.after.get(`${resource}\u0000${key}`),
  )
  written.signals = written.wrote.map((entry) => ({
    subject: entry.subject,
    version: entry.version,
    channels: plan.subjects.channels.get(entry.subject) ?? [],
  }))
  if (arrival) {
    await tx.query(
      `INSERT INTO store_commands
         (seq, command_id, name, actor, at, body, minted, request_id, duration_ms, channel, client)
       VALUES ($1::bigint, $2, $3, $4, $5::timestamptz, $6, $7, $8, $9::integer, $10, $11)`,
      [
        seq,
        arrival.commandId,
        arrival.name,
        arrival.actor,
        at.toISOString(),
        arrival.body,
        JSON.stringify(minted),
        request?.requestId ?? null,
        request === undefined ? null : elapsed(request),
        arrival.channel.kind,
        arrival.channel.kind === 'agent' ? arrival.channel.client.slice(0, 100) : null,
      ],
    )
  }
  if (upgrade !== undefined) {
    await tx.query('INSERT INTO store_upgrades (name, seq) VALUES ($1, $2::bigint)', [upgrade, seq])
  }
}

/* ------------------------------- Reading ---------------------------------- */

let reader: MockBackend | undefined

/** One catch-up that reads share; `asked` once it has asked for the head. */
type Round = { asked: boolean; done: Promise<void> }

/** The newest round: a read arriving while it has not asked yet joins it. */
let open: Round | undefined

/*
 * Reads share catch-ups. A read must see every write committed before it
 * arrived, so it joins only a round that has not asked for the head yet;
 * otherwise it starts the next one, which waits for the guard while the
 * running one holds it, and every read arriving meanwhile joins that. However
 * many reads a page sends at once, they cost one or two catch-ups, a
 * connection each, instead of a transaction and a turn of the guard apiece.
 * The round's statements count into the request that started it.
 */
function caughtUp(): { round: Round; joined: boolean } {
  if (open !== undefined && !open.asked) return { round: open, joined: true }
  const round: Round = { asked: false, done: Promise.resolve() }
  round.done = (async () => {
    try {
      for (let attempt = 1; ; attempt += 1) {
        try {
          /* A connection first, then the guard (see `guarded`). */
          await afterLongWork()
          await database().transaction(async (tx) => {
            await guarded(async () => {
              round.asked = true
              await catchUp(tx)
            })
          })
          return
        } catch (error) {
          if (!(error instanceof Behind) || attempt > 2) throw error
          /* The sync takes in what the rows engine wrote; this round asks again after it. */
          round.asked = false
          await syncTyped()
        }
      }
    } finally {
      /* Ended, even by failing before it asked: nobody joins it any more. */
      round.asked = true
    }
  })()
  open = round
  return { round, joined: false }
}

/** The typed engine's `read`: everything this instance has read, caught up. */
export async function typedRead<Result>(
  work: (backend: MockBackend, db: Db) => Result,
): Promise<{ result: Result; seq: number }> {
  const { createMockBackend } = await rules()
  for (let attempt = 1; ; attempt += 1) {
    const { round, joined } = caughtUp()
    const asked = performance.now()
    await round.done
    /* A read that joined waited for the cache; the one that started the round counts its own waits. */
    if (joined) noteCacheWait(performance.now() - asked)
    /*
     * The guard without a connection: `work` is synchronous and asks for none,
     * and no other catch-up is half taken in while it runs. Between the round
     * and this turn the sync, the move or a failed catch-up may have left the
     * cache empty or torn: then catch up again.
     */
    const answer = await guarded(() => {
      if (!cache.whole) return Promise.resolve(undefined)
      const db = new Overlay().db()
      reader ??= createMockBackend({ db, now: () => new Date(), newId: newEntityId })
      return Promise.resolve({ result: work(reader, db), seq: cache.seq })
    })
    if (answer !== undefined) {
      note({ engine: 'typed' })
      return answer
    }
    if (attempt >= 3)
      throw new StoreUnavailable('notCaughtUp', 'The cache kept being dropped under reads')
  }
}

/* ------------------------------- Taking rows in --------------------------- */

/** A record of `store_rows`, as the export carries it. */
export type RowRecord = { resource: string; key: string; data: string | null }

/**
 * Load rows of `store_rows` into the typed tables: the move, a sync after the
 * previous build wrote, and (later) an import. A row is changed only if it
 * differs, so history tables are touched only when a row upgrade reshaped
 * them; the caller sets `app.rewrite` for that. `lookup` finds parents for
 * the scopes of rows that reach their group through one.
 */
export async function ingest(tx: Queryable, records: readonly RowRecord[]): Promise<number> {
  const incoming = new Map<string, Map<string, unknown>>()
  for (const record of records) {
    if (record.data === null || !isResource(record.resource)) continue
    let table = incoming.get(record.resource)
    if (!table) incoming.set(record.resource, (table = new Map<string, unknown>()))
    table.set(record.key, JSON.parse(record.data))
  }
  function lookup(resource: ResourceName, key: string): unknown {
    return incoming.get(resource)?.get(key) ?? cache.rows.get(resource)?.get(key)?.row
  }
  const writes: RowWrite[] = []
  const processed: string[] = []
  for (const record of records) {
    if (record.resource === processedRows) {
      processed.push(record.key)
      continue
    }
    if (record.resource === deletedTable) continue
    /* The membership rows and their archive went with P3d: nothing of theirs is moved. */
    const resource = record.resource
    if (!isResource(resource)) continue
    const entry = cache.rows.get(resource)?.get(record.key)
    if (record.data === null) {
      if (entry?.row === undefined) continue
      writes.push({
        resource,
        key: record.key,
        body: undefined,
        gone: true,
        data: null,
        scope: entry.scope,
        version: entry.version,
      })
      continue
    }
    const body: unknown = JSON.parse(record.data)
    if (entry?.canonical === canonical(body)) continue
    let scope: string
    try {
      scope = scopeOfRow(resource, body, lookup)
    } catch (error) {
      /* An orphan (an attendance whose pelada is not there): name the row, not only the rule. */
      throw new Error(
        `${resource} ${record.key}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      )
    }
    writes.push({
      resource,
      key: record.key,
      body,
      gone: false,
      data: record.data,
      scope,
      version: entry?.version ?? 0,
    })
  }
  for (const record of records) {
    if (record.resource !== deletedTable) continue
    const [kind = '', id = ''] = record.key.split(/:(.*)/s)
    const resource = deletionTables[kind as DeletionKind]
    const parsed: unknown = record.data === null ? null : JSON.parse(record.data)
    const tombstone =
      parsed === null ? null : { by: field(parsed, 'by') ?? '', at: field(parsed, 'at') ?? '' }
    const write = writes.find(
      (candidate) => candidate.resource === resource && candidate.key === id,
    )
    if (write) write.deletion = tombstone
    else {
      const entry = cache.rows.get(resource)?.get(id)
      if (entry === undefined)
        throw new Error(`A tombstone for ${resource} ${id}, which is not stored`)
      writes.push({
        resource,
        key: id,
        body: undefined,
        gone: entry.row === undefined,
        data: null,
        scope: entry.scope,
        version: entry.version,
        deletion: tombstone,
      })
    }
  }
  writes.sort((a, b) =>
    a.resource === b.resource ? (a.key < b.key ? -1 : 1) : a.resource < b.resource ? -1 : 1,
  )
  await storeRows(tx, writes)
  if (processed.length > 0) {
    await tx.query(
      `INSERT INTO ${processedTable} (command_id) SELECT unnest($1::text[]) ON CONFLICT (command_id) DO NOTHING`,
      [pgArray(processed)],
    )
  }
  return writes.length + processed.length
}

/**
 * Take in what the rows engine wrote after the typed tables last did, under
 * the global lock held alone: the previous build served during a deploy or
 * after a rollback. Nothing for an operator to do; health shows the gap.
 */
/** The last sync that failed on this instance, and at which head: not tried again for a while. */
let syncFailure: { seq: number; at: number; message: string } | undefined

/** How long a failed sync is not tried again at the same head: every request would take the global lock alone. */
const syncRetryMs = 30_000

export async function syncTyped(): Promise<{ from: number; to: number; rows: number }> {
  if (syncFailure !== undefined && Date.now() - syncFailure.at < syncRetryMs) {
    const [meta] = await database().query('SELECT seq FROM store_meta WHERE id = 1')
    if (meta !== undefined && whole(meta, 'seq') === syncFailure.seq) {
      throw new StoreUnavailable(
        'syncFailing',
        `The typed tables cannot catch up: ${syncFailure.message}`,
      )
    }
  }
  try {
    const done = await syncOnce()
    syncFailure = undefined
    return done
  } catch (error) {
    if (error instanceof StoreUnavailable) throw error
    const message = error instanceof Error ? error.message.slice(0, 300) : 'failed'
    const [meta] = await database()
      .query('SELECT seq FROM store_meta WHERE id = 1')
      .catch(() => [])
    syncFailure = { seq: meta === undefined ? -1 : whole(meta, 'seq'), at: Date.now(), message }
    writeLine({ level: 'error', event: 'store.syncFailed', message })
    throw new StoreUnavailable('syncFailing', `The typed tables cannot catch up: ${message}`)
  }
}

async function syncOnce(): Promise<{ from: number; to: number; rows: number }> {
  return await database().transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
    return await guarded(
      async () =>
        await asLongWork(async () => {
          const head = await catchUp(tx, true)
          if (head.typedSeq >= head.seq) return { from: head.typedSeq, to: head.seq, rows: 0 }
          const records = await tx.query(
            `SELECT resource, key, data FROM store_rows WHERE seq > $1::bigint ORDER BY seq`,
            [head.typedSeq],
          )
          await tx.query(`SET LOCAL app.rewrite = 'sync'`)
          const rows = await ingest(
            tx,
            records.map((record) => ({
              resource: text(record, 'resource'),
              key: text(record, 'key'),
              data: textOrNull(record, 'data'),
            })),
          )
          await tx.query(
            'UPDATE store_meta SET typed_seq = seq, typed_generation = typed_generation + 1, subjects_floor = seq, scopes_floor = seq WHERE id = 1',
          )
          dropCache()
          note({ engine: 'typed', syncedRows: rows })
          return { from: head.typedSeq, to: head.seq, rows }
        }),
    )
  })
}

/** What health tells of this instance's last failed sync, if it is recent. */
export function lastSyncFailure(): { at: string; message: string } | null {
  if (syncFailure === undefined || Date.now() - syncFailure.at >= syncRetryMs) return null
  return { at: new Date(syncFailure.at).toISOString(), message: syncFailure.message }
}

/* ------------------------------- Digest and move -------------------------- */

/** Lines of the canonical digest: `resource \t key \t row`, sorted. */
function digestOf(lines: string[]): { digest: string; counts: Record<string, number> } {
  lines.sort()
  const counts: Record<string, number> = {}
  const hash = createHash('sha256')
  for (const line of lines) {
    const resource = line.slice(0, line.indexOf('\t'))
    counts[resource] = (counts[resource] ?? 0) + 1
    hash.update(line).update('\n')
  }
  return { digest: hash.digest('base64url'), counts }
}

/**
 * The digest of `store_rows`: every row the move carries (`ingest`), as the
 * contract reads it, keys sorted. The membership rows and their archive went
 * with P3d (docs/design/person-player.md, section 6.3): the move leaves them
 * behind, so they are left out here too.
 */
export async function rowsDigest(
  db: Queryable,
): Promise<{ digest: string; counts: Record<string, number> }> {
  const records = await db.query('SELECT resource, key, data FROM store_rows WHERE NOT gone')
  return digestOf(
    records
      .filter((record) => {
        const resource = text(record, 'resource')
        return isResource(resource) || resource === processedRows || resource === deletedTable
      })
      .map((record) => {
        const resource = text(record, 'resource')
        return `${resource}\t${text(record, 'key')}\t${canonical(JSON.parse(text(record, 'data')))}`
      }),
  )
}

/** The digest of the typed tables, in the same records `store_rows` would have. */
export async function typedDigest(
  db: Queryable,
): Promise<{ digest: string; counts: Record<string, number> }> {
  const lines: string[] = []
  for (const resource of resourceNames) {
    const records = await db.query(
      `SELECT ${columnsOf(resource)} FROM ${tableName(resource)} WHERE NOT gone OR ${deletable.has(resource) ? 'deleted_by IS NOT NULL' : 'false'}`,
    )
    for (const record of records) {
      const key = text(record, 'key')
      if (record.gone !== true) {
        lines.push(`${resource}\t${key}\t${canonical(JSON.parse(text(record, 'body')))}`)
      }
      const deletion = deletionOf(resource, key, record)
      if (deletion !== undefined)
        lines.push(`${deletedTable}\t${deletion.kind}:${key}\t${canonical(deletion)}`)
    }
  }
  for (const record of await db.query(`SELECT command_id FROM ${processedTable}`)) {
    lines.push(`${processedRows}\t${text(record, 'command_id')}\t{}`)
  }
  return digestOf(lines)
}

/**
 * Rows whose stored `scope` is not the one `scopeOfRow` gives their body now:
 * what `verify` checks besides the digests (`group_id` follows `scope` by the
 * tables' checks). At most `limit` named; `count` is all of them.
 */
export async function scopeProblems(
  db: Queryable,
  limit = 10,
): Promise<{ count: number; first: string[] }> {
  const bodies = new Map<string, Map<string, unknown>>()
  const stored: { resource: ResourceName; key: string; scope: string }[] = []
  for (const resource of resourceNames) {
    const held = new Map<string, unknown>()
    bodies.set(resource, held)
    for (const record of await db.query(
      `SELECT key, scope, body::text AS body FROM ${tableName(resource)} WHERE NOT gone`,
    )) {
      const key = text(record, 'key')
      held.set(key, JSON.parse(text(record, 'body')))
      stored.push({ resource, key, scope: text(record, 'scope') })
    }
  }
  function lookup(resource: ResourceName, key: string): unknown {
    return bodies.get(resource)?.get(key)
  }
  const first: string[] = []
  let count = 0
  for (const row of stored) {
    let wanted: string
    try {
      wanted = scopeOfRow(row.resource, bodies.get(row.resource)?.get(row.key), lookup)
    } catch {
      wanted = '(none)'
    }
    if (wanted === row.scope) continue
    count += 1
    if (first.length < limit) first.push(`${row.resource} ${row.key}: ${row.scope}, not ${wanted}`)
  }
  return { count, first }
}

export type MoveResult =
  | { moved: true; seq: number; rows: number; digest: string; counts: Record<string, number> }
  | {
      moved: false
      reason: 'mismatch' | 'already' | 'importing' | 'notCurrent' | 'failed'
      rows?: { digest: string; counts: Record<string, number> }
      typed?: { digest: string; counts: Record<string, number> }
      /** What the database refused, when it refused the copy: nothing was changed. */
      failure?: { code: string; message: string }
    }

/**
 * The move (docs/backend.md, "Typed store"): under the global lock held alone,
 * empty the typed tables, load every row of `store_rows` into them, compare
 * both digests, and only if they agree serve from them. One transaction: a
 * mismatch stores nothing.
 */
export async function moveToTyped(): Promise<MoveResult> {
  return await database()
    .transaction(async (tx): Promise<MoveResult> => {
      await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
      const [meta] = await tx.query('SELECT seq, engine, importing FROM store_meta WHERE id = 1')
      if (!meta) throw new Error('The store was not set up')
      if (text(meta, 'engine') === 'typed') return { moved: false, reason: 'already' }
      if (textOrNull(meta, 'importing') !== null) return { moved: false, reason: 'importing' }
      await tx.query(`SET LOCAL app.rewrite = 'move'`)
      for (const resource of [...resourceNames].reverse())
        await tx.query(`DELETE FROM ${tableName(resource)}`)
      await tx.query(`DELETE FROM ${processedTable}`)
      return await guarded(
        async (): Promise<MoveResult> =>
          await asLongWork(async () => {
            dropCache()
            const records = await tx.query(
              'SELECT resource, key, data FROM store_rows WHERE NOT gone ORDER BY resource, key',
            )
            const rows = await ingest(
              tx,
              records.map((record) => ({
                resource: text(record, 'resource'),
                key: text(record, 'key'),
                data: textOrNull(record, 'data'),
              })),
            )
            const before = await rowsDigest(tx)
            const after = await typedDigest(tx)
            if (before.digest !== after.digest) {
              dropCache()
              /* Thrown, so the transaction stores nothing; the answer is built from the error. */
              throw new MoveMismatch(before, after)
            }
            const seq = whole(meta, 'seq')
            await tx.query(
              `UPDATE store_meta SET engine = 'typed', typed_seq = seq, typed_generation = typed_generation + 1, subjects_floor = seq, scopes_floor = seq WHERE id = 1`,
            )
            dropCache()
            return { moved: true, seq, rows, digest: after.digest, counts: after.counts }
          }),
      )
    })
    .catch((error: unknown) => {
      if (error instanceof MoveMismatch) {
        return {
          moved: false,
          reason: 'mismatch',
          rows: error.rows,
          typed: error.typed,
        } satisfies MoveResult
      }
      /*
       * Anything else that stopped it (a key or check the database refused, a
       * row whose scope cannot be found): the transaction stored nothing; say
       * what, and which row when it is known.
       */
      const code: unknown =
        typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : undefined
      return {
        moved: false,
        reason: 'failed',
        failure: {
          code: typeof code === 'string' ? code : 'app',
          message: error instanceof Error ? error.message : String(error),
        },
      } satisfies MoveResult
    })
}

class MoveMismatch extends Error {
  constructor(
    readonly rows: { digest: string; counts: Record<string, number> },
    readonly typed: { digest: string; counts: Record<string, number> },
  ) {
    super('The typed tables do not hold what store_rows holds')
    this.name = 'MoveMismatch'
  }
}

/** How long after a page last read by subject going back is refused without the web's word. */
const readingWindow = '24 hours'

/**
 * Serve from `store_rows` again. Safe while `store_rows` is kept current (this
 * release), and refused (`webReading`) within a day of a page reading by
 * subject (`subjects_read_at`): that build cannot read the rows engine, so
 * its pages would stop loading. `webRolledBack` is the operator's word that
 * the web build before it serves again (docs/operations.md, the rollback rows).
 */
export async function moveBack(options: { webRolledBack: boolean }): Promise<{
  moved: boolean
  reason?: 'notCurrent' | 'already' | 'webReading'
  /** For `webReading`: when a page last read by subject. */
  lastRead?: string
}> {
  return await database().transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
    const [meta] = await tx.query(
      `SELECT engine, rows_current,
              subjects_read_at > now() - $1::interval AS reading,
              to_char(subjects_read_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS last_read
       FROM store_meta WHERE id = 1`,
      [readingWindow],
    )
    if (!meta) throw new Error('The store was not set up')
    if (text(meta, 'engine') === 'rows') return { moved: false, reason: 'already' }
    if (meta.rows_current !== true) return { moved: false, reason: 'notCurrent' }
    if (meta.reading === true && !options.webRolledBack) {
      return { moved: false, reason: 'webReading', lastRead: text(meta, 'last_read') }
    }
    await tx.query(
      `UPDATE store_meta SET engine = 'rows', typed_generation = typed_generation + 1 WHERE id = 1`,
    )
    await guarded(() => {
      dropCache()
      return Promise.resolve()
    })
    return { moved: true }
  })
}

/** What health says of the store: which engine serves, and how far the typed tables have got. */
export async function storeState(db: Queryable): Promise<{
  engine: string
  seq: number
  typedSeq: number
  behind: number
  rowsCurrent: boolean
}> {
  const [meta] = await db.query(
    'SELECT engine, seq, typed_seq, rows_current FROM store_meta WHERE id = 1',
  )
  if (!meta) throw new Error('The store was not set up')
  const engine = text(meta, 'engine')
  const seq = whole(meta, 'seq')
  const typedSeq = whole(meta, 'typed_seq')
  return {
    engine,
    seq,
    typedSeq,
    behind: engine === 'typed' ? seq - typedSeq : 0,
    rowsCurrent: meta.rows_current === true,
  }
}
