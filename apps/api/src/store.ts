import { createHash, randomUUID } from 'node:crypto'
import {
  Instant,
  LedgerEntry,
  positions,
  resourceNames,
  resources,
  rowKey,
  rowAsRead,
  type ApiError,
  type ResourceName,
  type Row,
  type SignalChannel,
  type SubjectKey,
} from '@repo/domain'
import type * as Mocks from '@repo/rules'
import {
  type ApiResponse,
  type Db,
  type FileStore,
  type MockBackend,
  type OpenAreas,
  type StoredFile,
  type WroteUncut,
} from '@repo/rules'
import { type Channel } from './channel'
import { newEntityId } from './entity-id'
import { currentRequest, describeError, elapsed, note, noteLockWait, writeLine } from './context'
import { forgetMigrationState } from './migrations'
import { scopeWatch } from './scope-watch'
import { database, text, textOrNull, whole, type Queryable } from './sql'
import { type Upgrade } from './upgrades'
import type * as TypedStoreModule from './typed-store'

/*
 * The first real store: the contract's rows in Postgres, and the rules of
 * `@repo/rules` run against them, one command at a time.
 *
 * A command takes one lock for the whole database, reads what other instances
 * wrote, runs the same handler the prototype runs on a private copy of the
 * rows, and writes what the handler changed, all in one transaction. A refusal
 * or an error writes nothing. This is the throwaway part (architecture.md
 * section 10): it holds for one group and falls over long before many, which
 * is when the typed schema and scoped reads of section 8 replace it.
 */

/** Rows by resource, then by key. Beside the contract's resources, the two kinds below. */
type Tables = Map<string, Map<string, unknown>>

/** What the prototype kept beside its tables, stored here as rows of their own. */
export const processedTable = '_processed'
export const deletedTable = '_deleted'

/**
 * What this instance has read so far. It moves forward only through `catchUp`,
 * never by a command's own writes, so two requests can never disagree about it.
 */
const cache = {
  rows: new Map() as Tables,
  /** The stored text of every row in `rows`, to tell what a command changed. */
  json: new Map<string, Map<string, string>>(),
  seq: 0,
  /** The timeline those rows are from: `store_meta.epoch` when they were read. */
  epoch: undefined as string | undefined,
  /**
   * When the write at `seq` was stored (`store_changes.at`), as the store said
   * it. The same `seq` written again on another timeline has another instant.
   */
  anchor: null as string | null,
}

/**
 * The shape of the contract's rows, as a number (docs/backend.md, rule 2).
 *
 * `stored()` parses every row a command touches through this build's contract
 * and drops what it does not know, so a build older than the rows would strip
 * fields in silence. Two numbers stop that, and they rise in different releases:
 *
 * - `reads` rises with the release that **learns** a field (it is optional
 *   there, and nothing writes it yet);
 * - `writes` rises with the next release, the one that **starts writing** it.
 *
 * The store keeps the highest `writes` any build has written under
 * (`store_meta.shape`, raised in the same transaction as that build's first
 * write). A build whose `reads` is below it refuses to write, with 503
 * `outdated`; it still reads. So rolling back from the writing release to the
 * one that only learned the field stays fully writable, and rolling back
 * further is loud instead of lossy. Never lower either number.
 */
/*
 * Shape 2 (reads): a usual day's `durationMinutes` and `playersPerTeam`
 * (`UsualSlot`). `writes` rises to 2 in the next release.
 *
 * Shape 3 (reads): a match may end at a number of goals (wave 19, C19.1):
 * `RotationRules.goalLimit` on a group's and a session's rules, and a session
 * match's `context.goalLimit`. `writes` rises to 3 one release after it
 * reaches 2.
 *
 * Shape 4: a membership's `billing` may be `unset` (wave 20, C20.4): how the
 * person pays is not set. Learned one release, written from the next, which
 * raised `writes` to 4 (and so to 2 and 3, all read since) and ships the row
 * upgrade `20261209_billing_unset`.
 *
 * Shape 5: a removed membership's `leftAt`, when the person left the group
 * (`ArchivedMembership`, C21.17). Learned one release; written from a release
 * whose `writes` is already past 5 (shape 6 raised it): `removeMember` sets
 * it and `restoreMember` drops it. No row upgrade: an older removal holds
 * nothing to derive the day from, and stays valid without one.
 *
 * Shape 6: a player's `adultFrom`, a minor's first day as an adult (C20.10).
 * Learned one release; the next raised `writes` to 6. Nothing writes it since
 * age is ignored (C24.2): a row that has one keeps it, read and kept by every
 * build since shape 6. No row upgrade.
 *
 * Shape 7: Person and Player (C24.14, docs/design/person-player.md). The
 * `people` rows; a Player's `groupId`, `personId`, `membershipId`, `standing`,
 * `attributes` and `playstyles`; a photo's `personId`; a group invitation's
 * `personId` and `linkPlayerId`; a Player's `linkedAt` (learned with P1's
 * readers, written by P2's links). Learned in P1, read everywhere through
 * `@repo/rules` `standing.ts`; written from P2, which raises `writes` to 7 and
 * ships the row upgrade that moves the memberships onto the Players.
 *
 * Shape 8: a session's `durationMinutes` (C25.4): a day is a start and a
 * duration. Learned one release; the next raises `writes` to 8, stops writing
 * `endsAt`, `startedAt` and `endedAt`, and ships the row upgrade
 * `20261211_session_duration` that folds them into the pair. C30.18 stops
 * knowing the three, still inside 8: a removal is stop writing, then stop
 * knowing, and nothing has written them since that upgrade.
 *
 * Shape 9: the stored overall, `Attributes.overall` (C25.3, "One scale" in
 * docs/architecture.md), wherever attributes are kept: a Player's, a
 * membership's, an attribute change's snapshots. Learned one release; the
 * next raises `writes` to 9 (here inside 10, written by C25.15 B before it)
 * and ships the row upgrade `20261211_stored_overall`, which stores each
 * player's computed overall at their position, so nothing visibly changes.
 *
 * Shape 10: a poll's `closesAt` (C25.15), when it closes by itself, so a day
 * finished late still gets its 48 hours. Learned one release (a poll without
 * it keeps the deadline derived from its day); the next raises `writes` to 10
 * and `finishSession` sets it. No row upgrade: an open poll without it keeps
 * the derived deadline.
 *
 * Shape 11: a group's `timeZone` (C25.14): the zone its days are kept in,
 * absent read as `defaultTimeZone`. Learned one release; the next raises
 * `writes` to 11 (past 9 and 10, so it ships with or after their write
 * halves), lets an organizer set it (`setGroupTimeZone`) and ships the row
 * upgrade `20261211_group_time_zone` that fills it.
 *
 * Shape 12: a Player may have no `account` (P3c, C24.16): who someone is,
 * verified or not, is their Person's, and nothing reads a Player's own.
 * Learned by P3c, which still writes it for the release before; P3d raises
 * `writes` to 12 (past 9 to 11, so it ships after their write halves) and
 * stops writing it, and stops knowing it: a row written again loses it. No
 * row upgrade: a row that has one keeps it, unread, until it is written.
 *
 * Shape 13: the caixa's opening balance, a ledger entry of kind `opening`,
 * and an expense's `payee`, who outside the group was paid (C27.3). A build
 * that does not know `opening` fails to parse such a row, so it is learned
 * one release (the readers and screens show both, nothing writes them) and
 * written from the next, which raises `writes` to 13 and adds
 * `recordOpening` and `recordExpense`'s `payee`. No row upgrade: nothing
 * older holds either.
 *
 * Shape 14: erasure (C27.14): a Player held for its person's request
 * (`erasureHold`), the request on the Person (`erasure`, with the code it
 * held), a link ended for good (`PlayerLink.erased`) and a forgotten guest
 * (`Player.forgotten`). A build that does not know them drops them when it
 * writes the row: a cancel could not link back, a request would vanish, a
 * forgotten guest would be offered again. Learned one release; only
 * erasures write them, so they stay shut (`erasuresWritable`, which also
 * needs `ERASURES=on`) until a later release raises `writes` to 14, after
 * shape 13's write half; C27.25 raises it, and erasure stays shut while
 * `ERASURES` is off. No row upgrade: nothing older holds any.
 * Also in shape 14, a ranked vote's count of voices (C27.24, decision 68):
 * each group's log of organizers (`Group.organizers`) and a closed vote's
 * `voices`. A build that does not know them drops them when it writes the
 * row: a closed vote would be counted again with two voices. Learned with
 * erasure; written from C27.25, which raises `writes` to 14
 * (`voiceCountWritable`) and whose upgrade `20261215_organizer_logs` starts
 * every group's log (`startOrganizerLogs` in @repo/rules) at that moment.
 * Before it every vote counted with two voices, as decision 60 built it.
 *
 * Shape 15: a team's formations per size (`BoardTeam.formations.bySize`) and
 * a pelada match's size (`MatchContext.session.playersPerTeam`), C30.1. A
 * build that does not know `bySize` fails to parse such a team; one that does
 * not know the match's size drops it when it writes the match. Learned by
 * release A, which carries a team's `bySize` through every edit but never
 * starts one; written since release B, which starts both: a team that
 * changes size keeps every size's formations, and a pelada game is stamped
 * with its size when it starts or is entered. No row upgrade: a team in the
 * one-size shape reads as the entry of its lineup's size, and a game with no
 * size as its sides lined up.
 *
 * Shape 16: ballots as rows (C30.11). A poll (`polls`, `competitionPolls`)
 * that stores no `ballots` or `votes` array keeps its ballots as rows of
 * `ballots`, one per voter. A build that does not know it fails to parse such
 * a poll (the array was required) and never reads the rows. Learned by the
 * learn release, which reads both modes and writes each poll the way it is,
 * so a poll is never split between an array and rows; it makes no row poll.
 * The release that raises `writes` to 16 opens new polls as row polls and
 * runs `ballotsToRows`, which moves every array to rows. It comes after C30.1
 * B has raised `writes` to 15. Written since the write release: a rollback
 * past it is to the learn release or later, which reads row polls.
 *
 * Shape 17: applications as rows (C30.12). An open call that stores no
 * `applications` array keeps them as rows of `callApplications`, one per
 * person on it. A build that does not know it fails to parse such a call
 * and never reads the rows. Learned by this release, which reads both modes
 * and writes each call the way it is (`storeCall`); it makes no row call.
 * The release that raises `writes` to 17 opens new calls as row calls and
 * runs `applicantsToPeople`, then `applicationsToRows`. It comes after
 * C30.11's write release. Written since the write release: a rollback past it
 * is to the learn release or later, which reads row calls.
 *
 * Shape 18: a post that someone is free names its Person as `personId`
 * (C30.15), where it said `playerId`. A build that does not know it fails to
 * parse such a post. Learned by this release, which reads either name and
 * still writes `playerId`; the scope check of `availabilities` reads either
 * since its migration. The release that raises `writes` to 18 writes
 * `personId` and stores every post again under it; it comes after the one
 * that raises `writes` to 17, whose upgrades first run `applicantsToPeople`
 * and then `applicationsToRows`. Written since the write release, whose
 * upgrade `20261219_availability_people` stores every post again under
 * `personId`: a rollback past it is to the learn release or later, which
 * reads either name.
 *
 * Shape 19: shared goalkeepers (architecture.md 18, "Shared goalkeepers"): a
 * session's and a championship's `keepers`, and a championship game's
 * `keepers` in its plan, all optional. Learned by the release before, which
 * reads them, keeps them through every write and seats them at a game's
 * kick-off. Written by this release: `keepers` on `changeTeams` and
 * `changeCompetitionTeams`, and in a game's plan through `planMatches`. No
 * upgrade: a row without them has none. A rollback past this release is to
 * the learn release, which reads them.
 */
export const rowShape = { reads: 19, writes: 19 } as const

/** The shape erasures write (shape 14): they stay shut until this build writes it. */
const erasureShape = 14

/**
 * Whether erasures and forgetting may write here: the operator's switch
 * (`ERASURES=on`) and a build whose `writes` covers shape 14, so a rollback
 * to a build that would strip their fields is refused instead (rule 2).
 */
export function erasuresWritable(): boolean {
  /* Widened: the shape is a constant of the build, and the test must survive the release that raises it. */
  const written: number = rowShape.writes
  return process.env.ERASURES === 'on' && written >= erasureShape
}

/** The typed store cannot answer for now (503): its cache is stuck, or its tables cannot catch up. */
export class StoreUnavailable extends Error {
  constructor(
    readonly reason: 'guardTimeout' | 'syncFailing' | 'notCaughtUp' | 'notTyped',
    message: string,
  ) {
    super(message)
    this.name = 'StoreUnavailable'
  }
}

/** Raised instead of writing while an import is loading this store (`transfer.ts`). */
export class Importing extends Error {
  constructor() {
    super('An import is loading this store: nothing else writes until it finishes or is abandoned')
    this.name = 'Importing'
  }
}

/** Raised instead of applying a logged command again, storing nothing. */
export class ReplayRefused extends Error {
  constructor(
    readonly code: 'sameEpoch' | 'idMismatch',
    message: string,
  ) {
    super(message)
    this.name = 'ReplayRefused'
  }
}

/** Raised instead of writing, by a build older than the rows it would rewrite. */
export class Outdated extends Error {
  constructor(readonly storeShape: number) {
    super(
      `The store's rows are of shape ${String(storeShape)}; this build reads up to ${String(rowShape.reads)} and would strip fields`,
    )
    this.name = 'Outdated'
  }
}

function tableOf<Value>(tables: Map<string, Map<string, Value>>, name: string): Map<string, Value> {
  let table = tables.get(name)
  if (!table) {
    table = new Map()
    tables.set(name, table)
  }
  return table
}

export function isResource(name: string): name is ResourceName {
  return name in resources
}

/* One request at a time touches the cache: a read in the middle of a catch-up would see half of it. */
let last: Promise<unknown> = Promise.resolve()

function exclusive<Result>(work: () => Promise<Result>): Promise<Result> {
  const run = last.then(work, work)
  last = run.catch(() => undefined)
  return run
}

/** What `store_meta` said when the rows were read. */
type Head = { seq: number; epoch: string; shape: number; importing: string | null }

let reader: MockBackend | undefined

/** Forget everything read so far: the store is not the one it was read from. */
function dropCache(): void {
  cache.rows.clear()
  cache.json.clear()
  cache.seq = 0
  cache.epoch = undefined
  cache.anchor = null
  reader = undefined
  forgetMigrationState()
}

/**
 * Take in every row written since this instance last looked.
 *
 * The cache only moves forward, and a restore moves the store back: an
 * instance that remembers a later store would write a difference against rows
 * that no longer exist. So the store's head and epoch come with the rows, in
 * the same statement; another epoch (the operator changes it after a restore),
 * or a head below what was read, drops the cache and reads everything again.
 *
 * Neither is enough alone: a restore brings the old epoch back with the data,
 * and writes after it (a replay) can carry the head past what this instance
 * read before anyone changed the epoch. So the instance also remembers when
 * the write it last read was stored, and asks for that again: the same `seq`
 * written on another timeline was stored at another instant, and an instance
 * that sees it reads everything again, whatever the operator did or forgot.
 */
async function catchUp(db: Queryable): Promise<Head> {
  const records = await db.query(
    `SELECT m.seq AS head, m.epoch, m.shape, m.importing, m.engine,
            (SELECT extract(epoch FROM c.at)::text FROM store_changes c WHERE c.seq = $1::bigint) AS anchor,
            (SELECT extract(epoch FROM c.at)::text FROM store_changes c
             WHERE c.seq = (SELECT max(s.seq) FROM store_rows s)) AS top_anchor,
            r.resource, r.key, r.data, r.seq
     FROM store_meta m
     LEFT JOIN store_rows r ON r.seq > $1::bigint
     WHERE m.id = 1`,
    [cache.seq],
  )
  const [first] = records
  if (!first) throw new Error('The store was not set up')
  /* The typed engine serves (docs/backend.md, "Typed store"): this request is run there. */
  if (text(first, 'engine') !== 'rows') throw new UseTyped()
  const head: Head = {
    seq: whole(first, 'head'),
    epoch: text(first, 'epoch'),
    shape: whole(first, 'shape'),
    importing: textOrNull(first, 'importing'),
  }
  if (
    (cache.epoch !== undefined && cache.epoch !== head.epoch) ||
    head.seq < cache.seq ||
    (cache.seq > 0 && textOrNull(first, 'anchor') !== cache.anchor)
  ) {
    dropCache()
    return await catchUp(db)
  }
  cache.epoch = head.epoch
  /* Of the newest row there is, which is where `cache.seq` stands once the rows below are in. */
  cache.anchor = textOrNull(first, 'top_anchor')
  for (const record of records) {
    /* A store with no row newer than the cache answers one line, with no row in it. */
    if (record.resource === null) continue
    const resource = text(record, 'resource')
    const key = text(record, 'key')
    const data = textOrNull(record, 'data')
    if (data === null) {
      tableOf(cache.rows, resource).delete(key)
      tableOf(cache.json, resource).delete(key)
    } else {
      tableOf(cache.rows, resource).set(key, rowAsRead(resource, JSON.parse(data)))
      /* As stored: a row read under another shape than it is stored in is a change once written. */
      tableOf(cache.json, resource).set(key, data)
    }
    cache.seq = Math.max(cache.seq, whole(record, 'seq'))
  }
  return head
}

/**
 * The prototype's storage interface over a set of tables. The casts are the
 * same ones `createDb` makes: a table only ever holds rows of its resource,
 * which `changesOf` checks against the contract before anything is stored.
 */
function dbOver(tables: Tables): Db {
  return {
    rows<Name extends ResourceName>(name: Name) {
      return [...tableOf(tables, name).values()] as Row<Name>[]
    },
    get<Name extends ResourceName>(name: Name, key: string) {
      return tableOf(tables, name).get(key) as Row<Name> | undefined
    },
    put(name, row) {
      tableOf(tables, name).set(rowKey(name, row), row)
    },
    remove(name, key) {
      tableOf(tables, name).delete(key)
    },
    wasProcessed: (commandId) => tableOf(tables, processedTable).has(commandId),
    markProcessed(commandId) {
      tableOf(tables, processedTable).set(commandId, {})
    },
    deletions: () => [...tableOf(tables, deletedTable).values()] as ReturnType<Db['deletions']>,
    deletion: (kind, id) =>
      tableOf(tables, deletedTable).get(`${kind}:${id}`) as ReturnType<Db['deletion']>,
    markDeleted(deletion) {
      tableOf(tables, deletedTable).set(`${deletion.kind}:${deletion.id}`, deletion)
    },
    unmarkDeleted(kind, id) {
      tableOf(tables, deletedTable).delete(`${kind}:${id}`)
    },
    /* Every request starts from `catchUp`, and a command's writes are stored by `changesOf`. */
    sync() {
      /* Nothing to take in: `catchUp` did. */
    },
    commit() {
      /* Nothing to save here: `write` stores the difference. */
    },
  }
}

/** A copy of everything, for a handler to change as it likes. */
function privateCopy(): Tables {
  const copy: Tables = new Map()
  for (const [resource, table] of cache.json) {
    const rows = tableOf(copy, resource)
    /* Handlers take rows unparsed: a post stored before shape 18 comes under its new name (C30.15). */
    for (const [key, data] of table) rows.set(key, rowAsRead(resource, JSON.parse(data)))
  }
  return copy
}

type Change = { resource: string; key: string; data: string | null }

/**
 * A row as it is stored: parsed by its contract schema, so defaults are in and
 * what the contract does not know is out, exactly as a client will read it.
 */
export function stored(resource: string, row: unknown): string {
  if (!isResource(resource)) return JSON.stringify(row)
  const parsed = resources[resource].safeParse(row)
  if (!parsed.success) {
    throw new Error(`A row of ${resource} breaks the contract: ${parsed.error.message}`)
  }
  /* `withheld` only describes a row served to a stranger: storing it would lose the truth. */
  if (resource === 'players') {
    const player = resources.players.parse(parsed.data)
    if (player.ageBand === 'withheld') {
      throw new Error('A row of players breaks the contract: withheld is never stored')
    }
  }
  return JSON.stringify(parsed.data)
}

/** What differs between a handler's copy and what is stored. */
function changesOf(copy: Tables): Change[] {
  const changes: Change[] = []
  for (const [resource, table] of copy) {
    const known = cache.json.get(resource)
    for (const [key, row] of table) {
      const before = known?.get(key)
      if (before !== undefined && JSON.stringify(row) === before) continue
      const data = stored(resource, row)
      if (data !== before) changes.push({ resource, key, data })
    }
  }
  for (const [resource, known] of cache.json) {
    const table = copy.get(resource)
    for (const key of known.keys()) {
      if (!table?.has(key)) changes.push({ resource, key, data: null })
    }
  }
  return changes
}

/** What a command changes in one resource, as counts. */
export type ResourceEffect = {
  resource: ResourceName
  created: number
  changed: number
  removed: number
}

/** What a command does to the caixa: the entries it adds and whose position moves, in centavos. */
export type MoneyEffect = {
  groupId: string
  entries: { id: string; kind: LedgerEntry['kind']; amount: number | null }[]
  /** Positive owes more, negative is owed more; `pot` is the group's cash. Only who moves. */
  positions: { party: string; before: number; after: number; change: number }[]
}

/** What a command changes, or would change: never a row's content. */
export type Effect = {
  resources: ResourceEffect[]
  rows: number
  /** Things put out of sight (a pelada, a championship, a group, a venue) or brought back. */
  deleted: number
  restored: number
  money: MoneyEffect[]
  /** Ids the server makes for it. */
  ids: number
}

function ledgerOf(table: Map<string, unknown> | undefined, groupId: string): LedgerEntry[] {
  const entries: LedgerEntry[] = []
  for (const row of table?.values() ?? []) {
    const entry = LedgerEntry.safeParse(row)
    if (entry.success && entry.data.groupId === groupId) entries.push(entry.data)
  }
  return entries
}

/** The caixa before and after, group by group, through the domain's own projection. */
function moneyOf(changes: readonly Change[], copy: Tables): MoneyEffect[] {
  const added = new Map<string, MoneyEffect['entries']>()
  for (const change of changes) {
    if (change.resource !== 'ledger' || change.data === null) continue
    const entry = LedgerEntry.safeParse(JSON.parse(change.data))
    if (!entry.success) continue
    const { id, kind, groupId } = entry.data
    const amount = entry.data.kind === 'reversal' ? null : entry.data.amount
    added.set(groupId, [...(added.get(groupId) ?? []), { id, kind, amount }])
  }
  return [...added].map(([groupId, entries]) => {
    const before = positions(ledgerOf(cache.rows.get('ledger'), groupId))
    const after = positions(ledgerOf(copy.get('ledger'), groupId))
    const parties = [...new Set([...before.keys(), ...after.keys()])].sort()
    return {
      groupId,
      entries,
      positions: parties
        .map((party) => {
          const was = before.get(party) ?? 0
          const is = after.get(party) ?? 0
          return { party, before: was, after: is, change: is - was }
        })
        .filter((position) => position.change !== 0),
    }
  })
}

/** Counts per resource, the tombstones, and the money: what `changes` amount to. */
function effectOf(changes: readonly Change[], copy: Tables, ids: number): Effect {
  const byResource = new Map<ResourceName, ResourceEffect>()
  let deleted = 0
  let restored = 0
  let rows = 0
  for (const change of changes) {
    const existed = cache.json.get(change.resource)?.has(change.key) === true
    if (change.resource === deletedTable) {
      if (change.data === null) restored += 1
      else if (!existed) deleted += 1
      continue
    }
    if (!isResource(change.resource)) continue
    rows += 1
    const counts = byResource.get(change.resource) ?? {
      resource: change.resource,
      created: 0,
      changed: 0,
      removed: 0,
    }
    if (change.data === null) counts.removed += 1
    else if (existed) counts.changed += 1
    else counts.created += 1
    byResource.set(change.resource, counts)
  }
  return {
    resources: [...byResource.values()].sort((a, b) => a.resource.localeCompare(b.resource)),
    rows,
    deleted,
    restored,
    money: moneyOf(changes, copy),
    ids,
  }
}

/**
 * What of an effect a confirmation stands for: the counts and the amounts,
 * never an id or an instant, which differ between the dry run and the write.
 * Two runs of one command against the same rows give the same digest.
 */
export function effectDigest(effect: Effect): string {
  const said = {
    resources: effect.resources,
    deleted: effect.deleted,
    restored: effect.restored,
    money: effect.money.map((money) => ({
      groupId: money.groupId,
      entries: money.entries.map((entry) => [entry.kind, entry.amount]),
      changes: money.positions.map((position) => [position.party, position.change]),
    })),
  }
  return createHash('sha256').update(JSON.stringify(said)).digest('base64url')
}

/** Raised instead of applying a confirmed command whose effect is no longer the one confirmed. */
export class EffectChanged extends Error {
  constructor() {
    super('What this command would change is no longer what was confirmed')
    this.name = 'EffectChanged'
  }
}

function bytesOf(encoded: string): ArrayBuffer {
  const buffer = Buffer.from(encoded, 'base64')
  const bytes = new ArrayBuffer(buffer.byteLength)
  new Uint8Array(bytes).set(buffer)
  return bytes
}

async function fileFrom(db: Queryable, id: string): Promise<StoredFile | undefined> {
  const [record] = await db.query(
    `SELECT content_type, encode(bytes, 'base64') AS bytes FROM store_files WHERE id = $1`,
    [id],
  )
  if (!record) return undefined
  return { contentType: text(record, 'content_type'), bytes: bytesOf(text(record, 'bytes')) }
}

/** Uploaded bytes, written in the same transaction as the row that names them. */
export function filesIn(db: Queryable): FileStore {
  return {
    async put(id, file) {
      await db.query(
        `INSERT INTO store_files (id, content_type, bytes)
         VALUES ($1, $2, decode($3, 'base64'))
         ON CONFLICT (id) DO NOTHING`,
        [id, file.contentType, Buffer.from(file.bytes).toString('base64')],
      )
    },
    get: (id) => fileFrom(db, id),
  }
}

/**
 * Loaded on demand, like everywhere else the prototype's rules are used by
 * value. Named, never the whole module: a namespace keeps every export of
 * `@repo/rules` in the function.
 */
export async function rules(): Promise<
  Pick<typeof Mocks, 'createMockBackend' | 'mintsCodesFor' | 'wasApplied'>
> {
  const { createMockBackend, mintsCodesFor, wasApplied } = await import('@repo/rules')
  return { createMockBackend, mintsCodesFor, wasApplied }
}

/** One lock for every write: commands are applied one at a time, in the order they arrive. */
export const writeLock = 734_211

/** A command as it arrived, for the log. */
export type Arrival = {
  commandId: string
  name: string
  actor: string | null
  body: string
  /** Through what it came: the web app, the operator, or an agent and which (`channel.ts`). */
  channel: Channel
}

/** How a write differs from a command arriving now. */
export type WriteOptions = {
  /** The command, for the log. Uploads and the operator's changes have none. */
  arrival?: Arrival
  /** A row upgrade: skipped when recorded, recorded with its rows otherwise. */
  upgrade?: string
  /**
   * A command sent again from the log: when it was first applied, the ids made
   * for it then, and the epoch of the store that log was read from.
   */
  replay?: { at: Date; minted: readonly string[]; lostEpoch: string }
  /**
   * Run it and store nothing: no row, no `seq`, no change feed entry, no log
   * line, and the command id stays unused. The answer says what it would do.
   */
  dryRun?: true
  /**
   * A confirmed command: the digest of the effect that was confirmed. Its
   * command id applies once, like any other (a repeat is acknowledged and
   * changes nothing); another effect stores nothing (`EffectChanged`).
   * Decided here, under the lock.
   */
  confirmed?: { effect: string }
}

/** What a write did. `seq` is 0 when nothing was stored. */
export type Written = {
  response: ApiResponse
  seq: number
  rows: number
  skipped: boolean
  made: number
  /** The command id was applied before: nothing ran. */
  repeated: boolean
  /** What it changed, or for a dry run would change. Absent for a refusal. */
  effect: Effect | undefined
  /** How far the store had got when this ran. */
  head: number
  /**
   * What it wrote into each subject, as a command's answer carries it
   * (docs/design/data-loading.md section 6). Empty when nothing was written
   * (a repeated command id: the device asks "since"), and from the rows
   * engine, which keeps no subjects.
   */
  wrote: WroteUncut[]
  /** Each subject it moved, at its new version, and where its signal goes: published once committed. */
  signals: PlannedSignal[]
}

/** A subject's new version and the channels told of it (`signals.ts`). */
export type PlannedSignal = { subject: SubjectKey; version: number; channels: SignalChannel[] }

/**
 * Run `work` as the only writer, on a private copy, and store what it changed.
 * Anything but a 204 stores nothing.
 */
async function rowsWrite(
  origin: string | null,
  options: WriteOptions,
  work: (
    backend: MockBackend,
    db: Db,
    publish: (names: readonly ResourceName[]) => void,
  ) => ApiResponse | Promise<ApiResponse>,
): Promise<Written> {
  const { arrival, upgrade, replay, dryRun, confirmed } = options
  const { createMockBackend, mintsCodesFor, wasApplied } = await rules()
  /* Read once, here: what runs inside the driver's callbacks may not see it. */
  const request = currentRequest()
  /* Waiting counts both the line of this instance's requests and the lock across instances. */
  const asked = performance.now()
  /* What this write stored: told only once it committed, so a rolled-back write reports none. */
  const stored: Omit<Written, 'response'> = {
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
  const response = await exclusive(() =>
    database().transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
      noteLockWait(performance.now() - asked)
      const head = await catchUp(tx)
      stored.head = cache.seq
      /* Under the lock: no other build can raise the shape between this check and the write. */
      if (head.shape > rowShape.reads) throw new Outdated(head.shape)
      if (head.importing !== null) throw new Importing()
      /*
       * A restore brings the lost timeline's epoch back with its data. Until
       * the operator has changed it, instances and open pages cannot tell the
       * restored store from the one they remember: nothing is sent again.
       */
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
          stored.skipped = true
          return { status: 204 } satisfies ApiResponse
        }
      }
      const copy = privateCopy()
      const db = dbOver(copy)
      /* A command id applied before asks for no ids and changes nothing: it is not a mismatch. */
      const repeated = arrival !== undefined && wasApplied(db, arrival.actor, arrival.commandId)
      stored.repeated = repeated
      const changed = new Set<ResourceName>()
      const minted: string[] = []
      const at = replay?.at ?? new Date()
      function publish(names: readonly ResourceName[]) {
        for (const name of names) changed.add(name)
      }
      const backend = createMockBackend({
        db,
        now: () => at,
        newId() {
          /* Sent again, a command gets the ids it got the first time: later commands name them. */
          const id = replay?.minted[minted.length] ?? newEntityId()
          minted.push(id)
          return id
        },
        signals: { publish },
        files: filesIn(tx),
        simulatedChecks: simulatedChecks(),
        mintsCodes: mintsCodesFor(replay?.minted),
        open: openAreas(),
        scopeGuard: scopeWatch,
      })
      const response = await work(backend, db, publish)
      if (response.status !== 204) return response
      stored.made = minted.length
      /*
       * The ids are handed out by position. A handler that now asks for more or
       * fewer than it did would give later commands ids they do not name: the
       * rules changed since, and this write stores nothing.
       */
      if (replay !== undefined && !repeated && minted.length !== replay.minted.length) {
        throw new ReplayRefused(
          'idMismatch',
          `The command asked for ${String(minted.length)} ids and the log has ${String(replay.minted.length)}: the rules changed since it was applied`,
        )
      }
      const changes = changesOf(copy)
      stored.effect = effectOf(changes, copy, minted.length)
      /* A dry run ends here: every check ran, the rows are valid, and no statement wrote. */
      if (dryRun) return response
      /*
       * A confirmed command whose id was applied already changes nothing and is
       * answered as any retry is (applied): a model whose answer was lost must
       * not be pushed to dry-run again under a new id and pay twice.
       */
      if (
        confirmed !== undefined &&
        !repeated &&
        effectDigest(stored.effect) !== confirmed.effect
      ) {
        throw new EffectChanged()
      }
      if (changes.length === 0) {
        if (upgrade !== undefined) {
          await tx.query('INSERT INTO store_upgrades (name) VALUES ($1)', [upgrade])
        }
        return response
      }
      /* The shape rises with the first write of the release that writes it, in that write. */
      const [moved] = await tx.query(
        `UPDATE store_meta SET seq = seq + 1, shape = GREATEST(shape, $1::integer)
         WHERE id = 1 RETURNING seq`,
        [rowShape.writes],
      )
      if (!moved) throw new Error('The store was not set up')
      const seq = whole(moved, 'seq')
      stored.seq = seq
      stored.rows = changes.length
      await tx.query(
        `INSERT INTO store_rows (resource, key, data, gone, seq)
         SELECT x.r, x.k, x.d, x.d IS NULL, $2::bigint
         FROM json_to_recordset(($1::text)::json) AS x(r text, k text, d text)
         ON CONFLICT (resource, key)
         DO UPDATE SET data = EXCLUDED.data, gone = EXCLUDED.gone, seq = EXCLUDED.seq`,
        [
          JSON.stringify(
            changes.map((change) => ({ r: change.resource, k: change.key, d: change.data })),
          ),
          seq,
        ],
      )
      await tx.query(
        'INSERT INTO store_changes (seq, origin, resources) VALUES ($1::bigint, $2, $3)',
        [seq, origin, JSON.stringify([...changed])],
      )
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
            /* Until it was stored: the commit and the answer come after. */
            request === undefined ? null : elapsed(request),
            arrival.channel.kind,
            arrival.channel.kind === 'agent' ? arrival.channel.client.slice(0, 100) : null,
          ],
        )
      }
      if (upgrade !== undefined) {
        await tx.query('INSERT INTO store_upgrades (name, seq) VALUES ($1, $2::bigint)', [
          upgrade,
          seq,
        ])
      }
      return response
    }),
  )
  if (stored.rows > 0) note({ changeSeq: stored.seq, rowsChanged: stored.rows })
  return { response, ...stored }
}

/** The rows engine met a store the typed engine serves. */
class UseTyped extends Error {
  constructor() {
    super('The store is served by the typed engine')
    this.name = 'UseTyped'
  }
}

type TypedStore = typeof TypedStoreModule

/** Which engine this instance last found serving: asked again whenever one meets the other. */
let engine: 'rows' | 'typed' = 'rows'

async function typedEngine(): Promise<TypedStore> {
  return await import('./typed-store')
}

/**
 * Run a write on the engine that serves (`store_meta.engine`): each engine
 * reads it with the head and hands over when it meets the other, so a move
 * or a move back is followed at once, by every instance.
 */
async function write(
  origin: string | null,
  options: WriteOptions,
  work: (
    backend: MockBackend,
    db: Db,
    publish: (names: readonly ResourceName[]) => void,
  ) => ApiResponse | Promise<ApiResponse>,
  /**
   * Set when `work` is only the named command with this body (a command or
   * its dry run): with `SCOPED_WRITES` on it then runs through the scoped
   * runner instead, which runs the command by name from the arrival.
   */
  named?: { body: unknown },
): Promise<Written> {
  const typed = await typedEngine()
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const { arrival } = options
      const written =
        engine !== 'typed'
          ? await rowsWrite(origin, options, work)
          : named !== undefined &&
              arrival !== undefined &&
              options.upgrade === undefined &&
              options.replay === undefined &&
              scopedWrites()
            ? await (
                await import('./scoped-runner')
              ).scopedWrite(origin, {
                ...options,
                arrival: { ...arrival, body: JSON.stringify(named.body) },
              })
            : await typed.typedWrite(origin, options, work)
      /* Committed: tell the subjects' channels, without holding the answer back (`signals.ts`). */
      if (written.signals.length > 0) await tellCommitted(written.signals, origin)
      return written
    } catch (error) {
      if (error instanceof UseTyped) engine = 'typed'
      else if (error instanceof typed.EngineSwitched) engine = error.engine
      else throw error
    }
  }
  throw new Error('The store kept changing engines')
}

/** Publishing a committed write's signals never turns it into a failure: the poll covers a lost one. */
export async function tellCommitted(
  signals: PlannedSignal[],
  origin: string | null,
): Promise<void> {
  try {
    const { publishAfterCommit } = await import('./signals')
    publishAfterCommit(signals, origin)
  } catch (error) {
    writeLine({ level: 'warn', event: 'signals.publish', failed: 1, error: describeError(error) })
  }
}

/** What asking for a command without applying it answers. */
export type Preview =
  | {
      accepted: true
      /** The command id was applied before: sending it again changes nothing. */
      alreadyApplied: boolean
      effect: Effect
      /** How far the store had got: the dry run is of the rows at that point. */
      seq: number
    }
  | { accepted: false; status: number; error: ApiError['error']; seq: number }

/**
 * A command asked for and not applied: it waits its turn like any write, runs
 * under the same lock and rules against the rows as they are, and stores
 * nothing. The command id is not used up: the same one applies it afterwards.
 */
export async function preview(
  name: string,
  body: unknown,
  actor: string | null,
  commandId: string,
): Promise<Preview> {
  const written = await write(
    null,
    {
      dryRun: true,
      arrival: { commandId, name, actor, body: '', channel: { kind: 'web' } },
    },
    (backend) => backend.execute(name, body, actor),
    { body },
  )
  const { response } = written
  if (response.status === 204) {
    return {
      accepted: true,
      alreadyApplied: written.repeated,
      effect: written.effect ?? effectOf([], new Map(), 0),
      seq: written.head,
    }
  }
  if (response.status === 200) throw new Error('A command answered with rows')
  return {
    accepted: false,
    status: response.status,
    error: response.body.error,
    seq: written.head,
  }
}

/** `POST /api/v1/commands/{name}`: the prototype's handler, stored for real. */
export async function execute(
  name: string,
  body: unknown,
  actor: string | null,
  origin: string | null,
  commandId: string,
  channel: Channel,
  /** For a confirmed command: the digest of the effect that was confirmed. */
  confirmed?: { effect: string },
  /** Told what the command wrote into each subject, once it is stored (a batch's answer). */
  onWrote?: (wrote: WroteUncut[]) => void,
): Promise<ApiResponse> {
  const written = await write(
    origin,
    {
      arrival: { commandId, name, actor, body: JSON.stringify(body), channel },
      ...(confirmed === undefined ? {} : { confirmed }),
    },
    (backend) => backend.execute(name, body, actor),
    { body },
  )
  onWrote?.(written.wrote)
  return written.response
}

/**
 * The switch (C22.8 step 7): whether a command, and asking for one without
 * applying it, runs through the scoped runner (`scoped-runner.ts`), which
 * reads only the rows its scopes hold, instead of over this instance's
 * whole-store cache, and whether the polls past their deadline close the
 * same way. Read per write, like `SCOPED_SHADOW`. Off, everything is as
 * before: both ways take the same locks and store through the same
 * `storePlan`, so an instance on either way writes beside one on the other,
 * and turning it off needs no change to the data. Uploads, the operator's
 * changes, upgrades and replays stay on the typed engine's own way. With it
 * on, the shadow has nothing to compare: it hangs off the old way's write.
 */
export function scopedWrites(): boolean {
  return process.env.SCOPED_WRITES === '1'
}

/** An upload: the bytes and the row that names them, together. */
export async function upload(
  origin: string | null,
  work: (backend: MockBackend) => Promise<ApiResponse>,
): Promise<ApiResponse> {
  return (await write(origin, {}, work)).response
}

/**
 * Whether the checks the prototype only pretends to make pass here as they do
 * there (`simulatedChecks` in `@repo/rules`): identity verification and a payer
 * confirming their own Pix. Unset, they are refused with `simulated`; never set
 * where real people's rows are. Read per write.
 */
export function simulatedChecks(): boolean {
  return process.env.SIMULATED_CHECKS === '1'
}

/**
 * The unfinished areas open here (C24.11): each refuses its commands with
 * `unavailable` until its own variable is `1`. In step with the web app's
 * `VITE_SHOW_*` of the same area: open one on both sides or neither
 * (docs/operations.md). Read per write, like `SIMULATED_CHECKS`.
 */
export function openAreas(): OpenAreas {
  return {
    bookings: process.env.OPEN_BOOKINGS === '1',
    erasures: erasuresWritable(),
    voiceCount: voiceCountWritable(),
  }
}

/** The shape the count of a ranked vote's voices writes (decision 68): the groups' log, a closed vote's `voices`. */
const voiceCountShape = 14

/**
 * Whether the groups' log of organizers and a closed vote's voices may be
 * written here: a build whose `writes` covers shape 14, so a rollback to a
 * build that would strip them is refused instead (rule 2). Until then every
 * vote counts with two voices (C27.24).
 */
export function voiceCountWritable(): boolean {
  /* Widened: the shape is a constant of the build, and the test must survive the release that raises it. */
  const written: number = rowShape.writes
  return written >= voiceCountShape
}

/** A change made by the operator, outside any command. `work` returns the resources it changed. */
export async function operate(work: (db: Db) => readonly ResourceName[]): Promise<void> {
  await write(null, {}, (_backend, db, publish) => {
    publish(work(db))
    return { status: 204 }
  })
}

/**
 * Run the row upgrades that have not run here, in order, each as one write
 * (`upgrades.ts`). Safe to call again, and from two places at once: the write
 * lock orders them and the record makes the second a no-op.
 */
export async function runUpgrades(
  upgrades: readonly Upgrade[],
): Promise<{ name: string; seq: number | null; rows: number }[]> {
  const applied: { name: string; seq: number | null; rows: number }[] = []
  for (const upgrade of upgrades) {
    /*
     * Read just before, outside the write lock: someone erased in between is
     * an id that names nobody, and the upgrade that needs it stops instead.
     */
    const facts = { erased: await erasedPeople() }
    const written = await write(null, { upgrade: upgrade.name }, (_backend, db, publish) => {
      publish(upgrade.run(db, Instant.parse(new Date().toISOString()), facts))
      return { status: 204 }
    })
    if (!written.skipped) {
      applied.push({
        name: upgrade.name,
        seq: written.rows > 0 ? written.seq : null,
        rows: written.rows,
      })
    }
  }
  return applied
}

/** Every Person an `erasePerson` command in the log erased (a row upgrade's `erased`). */
async function erasedPeople(): Promise<Set<string>> {
  const records = await database().query(
    `SELECT DISTINCT actor FROM store_commands WHERE name = 'erasePerson' AND actor IS NOT NULL`,
  )
  return new Set(records.map((record) => text(record, 'actor')))
}

/** The names of the upgrades recorded as run. */
export async function upgradesRun(db: Queryable = database()): Promise<string[]> {
  const records = await db.query('SELECT name FROM store_upgrades ORDER BY name')
  return records.map((record) => text(record, 'name'))
}

/** A command as the log has it, to be applied again after a restore. */
export type Logged = {
  /** The epoch of the store the log was read from: the timeline that was lost. */
  lostEpoch: string
  commandId: string
  name: string
  actor: string | null
  at: Date
  body: unknown
  minted: readonly string[]
  /** Through what it first came, when the log says: an older log does not. */
  channel?: Channel
}

/**
 * Apply a logged command again (after a restore to a moment before it). It
 * runs as it did: the same actor, the same instant, and the ids the server
 * made for it the first time, so commands after it that name those ids still
 * find them. A command id already applied changes nothing, as for any retry.
 * Throws `ReplayRefused`, storing nothing, while the store still has the lost
 * timeline's epoch, and when the handler asks for another number of ids than
 * it did the first time.
 */
export async function replay(
  logged: Logged,
): Promise<{ response: ApiResponse; seq: number; rows: number; made: number }> {
  const { response, seq, rows, made } = await write(
    null,
    {
      arrival: {
        commandId: logged.commandId,
        name: logged.name,
        actor: logged.actor,
        body: JSON.stringify(logged.body),
        /* It is the same command, sent again: it keeps the channel it came through. */
        channel: logged.channel ?? { kind: 'operator' },
      },
      replay: { at: logged.at, minted: logged.minted, lostEpoch: logged.lostEpoch },
    },
    (backend) => backend.execute(logged.name, logged.body, logged.actor),
  )
  return { response, seq, rows, made }
}

/**
 * Start a new timeline: every instance drops what it read at its next request,
 * and every open page reads everything again. The first thing after a restore,
 * before anything is written or sent again, and once more when the replay is done.
 */
export async function changeEpoch(): Promise<{ epoch: string; seq: number }> {
  return await exclusive(() =>
    database().transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
      const [head] = await tx.query(
        'UPDATE store_meta SET epoch = $1 WHERE id = 1 RETURNING epoch, seq',
        [randomUUID()],
      )
      if (!head) throw new Error('The store was not set up')
      return { epoch: text(head, 'epoch'), seq: whole(head, 'seq') }
    }),
  )
}

/** Reads what is stored now, from the engine that serves. `seq` is how far this answer goes. */
export async function read<Result>(
  work: (backend: MockBackend, db: Db) => Result,
): Promise<{ result: Result; seq: number }> {
  const typed = await typedEngine()
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      if (engine === 'typed') return await typed.typedRead(work)
      return await rowsRead(work)
    } catch (error) {
      if (error instanceof UseTyped) engine = 'typed'
      else if (error instanceof typed.EngineSwitched) engine = error.engine
      else throw error
    }
  }
  throw new Error('The store kept changing engines')
}

async function rowsRead<Result>(
  work: (backend: MockBackend, db: Db) => Result,
): Promise<{ result: Result; seq: number }> {
  const { createMockBackend } = await rules()
  return exclusive(async () => {
    await catchUp(database())
    const db = dbOver(cache.rows)
    reader ??= createMockBackend({ db, now: () => new Date(), newId: newEntityId })
    return { result: work(reader, db), seq: cache.seq }
  })
}

/**
 * `changesSince` and the subjects that moved after `since` up to the head it
 * reads (`movedBetween`), in one statement (step 9b of
 * w25-handlers-move.md): the poll's two reads in one round trip. `moved` is
 * asked only with a `limit` (a reader with channels and a cursor), and is
 * undefined when more than `limit` moved.
 */
export async function changesAndMoved(
  since: number | undefined,
  origin: string | null,
  groups: readonly string[] | null,
  limit: number | null,
): Promise<{
  seq: number
  epoch: string
  changed: ResourceName[]
  moved: { subject: string; version: number }[] | undefined
}> {
  const records = await database().query(
    `WITH m AS (SELECT seq, epoch FROM store_meta WHERE id = 1)
     SELECT 'head' AS r, m.seq AS head, m.epoch, NULL::text AS resources,
       NULL::text AS subject, NULL::bigint AS version FROM m
     UNION ALL SELECT 'changed', NULL, NULL, c.resources, NULL, NULL
     FROM store_changes c
     WHERE c.seq > $1::bigint AND ($2::text IS NULL OR c.origin IS DISTINCT FROM $2::text)
      AND ($3::text[] IS NULL OR c.scopes IS NULL
           OR EXISTS (SELECT 1 FROM unnest(c.scopes) AS s(scope)
                      WHERE (s.scope NOT LIKE 'g:%' AND s.scope NOT LIKE 'to:%' AND s.scope NOT LIKE 'day:%')
                         OR s.scope = ANY($3::text[])))
     UNION ALL (SELECT 'moved', NULL, NULL, NULL, h.subject, h.version
       FROM subject_heads h, m
       WHERE $4::int IS NOT NULL AND h.version > $5::bigint AND h.version <= m.seq
       ORDER BY h.version LIMIT $4::int + 1)`,
    [
      since ?? Number.MAX_SAFE_INTEGER,
      origin,
      groups === null ? null : `{${groups.map((scope) => JSON.stringify(scope)).join(',')}}`,
      limit,
      since ?? 0,
    ],
  )
  const first = records.find((record) => record.r === 'head')
  if (!first) throw new Error('The store was not set up')
  const seq = whole(first, 'head')
  const epoch = text(first, 'epoch')
  const moved: { subject: string; version: number }[] = []
  const changed = new Set<ResourceName>()
  for (const record of records) {
    if (record.r === 'moved') {
      moved.push({ subject: text(record, 'subject'), version: whole(record, 'version') })
    }
    const resourcesChanged = record.r === 'changed' ? textOrNull(record, 'resources') : null
    if (resourcesChanged !== null) for (const name of names(resourcesChanged)) changed.add(name)
  }
  moved.sort((a, b) => a.version - b.version)
  return {
    seq,
    epoch,
    changed: since !== undefined && since > seq ? [...resourceNames] : [...changed],
    moved: limit !== null && moved.length > limit ? undefined : moved,
  }
}

/** A stored file's bytes. */
export function readFile(id: string): Promise<StoredFile | undefined> {
  return fileFrom(database(), id)
}

function names(encoded: string): ResourceName[] {
  const parsed: unknown = JSON.parse(encoded)
  return Array.isArray(parsed)
    ? parsed.filter((name): name is ResourceName => typeof name === 'string' && isResource(name))
    : []
}

/**
 * What changed after `since`, made by anyone but `origin`: resource names, never
 * data. A caller that names no origin hears of every change, the operator's
 * included. A cursor ahead of the store (it was replaced) means everything
 * changed; so does an `epoch` other than the one the caller last heard, which
 * the caller checks itself (`signals.ts`): after a restore and the commands
 * sent again, the head may be past a cursor from the timeline that was lost.
 */
export async function changesSince(
  since: number | undefined,
  origin: string | null,
  /**
   * The scopes the caller reads (`scope.ts`): a write only to other groups,
   * meant for other people (`to:`) or to other days (`day:`), is not told. A write of shared rows
   * (people, venues), or one by the rows engine, which records no scopes, is
   * told to everyone. `null`: everything.
   */
  groups: readonly string[] | null = null,
): Promise<{ seq: number; epoch: string; changed: ResourceName[] }> {
  const records = await database().query(
    `SELECT m.seq AS head, m.epoch, c.resources
     FROM store_meta m
     LEFT JOIN store_changes c
       ON c.seq > $1::bigint AND ($2::text IS NULL OR c.origin IS DISTINCT FROM $2::text)
      AND ($3::text[] IS NULL OR c.scopes IS NULL
           OR EXISTS (SELECT 1 FROM unnest(c.scopes) AS s(scope)
                      WHERE (s.scope NOT LIKE 'g:%' AND s.scope NOT LIKE 'to:%' AND s.scope NOT LIKE 'day:%')
                         OR s.scope = ANY($3::text[])))
     WHERE m.id = 1`,
    [
      since ?? Number.MAX_SAFE_INTEGER,
      origin,
      groups === null ? null : `{${groups.map((scope) => JSON.stringify(scope)).join(',')}}`,
    ],
  )
  const [first] = records
  if (!first) throw new Error('The store was not set up')
  const seq = whole(first, 'head')
  const epoch = text(first, 'epoch')
  if (since !== undefined && since > seq) return { seq, epoch, changed: [...resourceNames] }
  const changed = new Set<ResourceName>()
  for (const record of records) {
    const resourcesChanged = textOrNull(record, 'resources')
    if (resourcesChanged !== null) for (const name of names(resourcesChanged)) changed.add(name)
  }
  return { seq, epoch, changed: [...changed] }
}
