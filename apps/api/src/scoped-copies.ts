import { text, whole, type Queryable } from './sql'
import { pgArray, type Entry } from './typed-store'

/*
 * The scoped runner's copies (C22.8 part 2, step 5, slice 2;
 * docs/design/notes/w25-handlers-move.md section 2, "The copy, and the
 * group's version"): each stored scope's rows as read, kept between
 * commands on this instance, checked against `scope_heads` in the
 * transaction that uses them. The copy is an optimisation: every row a
 * command writes is still checked by its version, so a copy that is wrong
 * costs a retry, never a lost write. It is still never trusted when it may
 * be stale:
 * - a scope whose head moved past the copy is read again, from the keys the
 *   log names for it (`store_changes`), or whole below the floor;
 * - a head the log did not keep (`scopes_seq` behind the store's head: the
 *   previous build, the rows engine, a sync or an import wrote) makes every
 *   copy stale until a write that keeps the heads raises the floor past it;
 * - a new epoch or typed generation (a restore, a move, an engine switch)
 *   drops every copy.
 */

/** One stored scope as read: its rows by resource and key, and the store's head when read. */
export type HeldScope = {
  readonly scope: string
  /** The store's head before the rows were read: every write at or below it is in them. */
  readAt: number
  rows: Map<string, Map<string, Entry>>
  size: number
}

/** The store's head and what `scope_heads` holds of it, read with the scope's own head. */
export type ScopeHead = {
  seq: number
  epoch: string
  generation: number
  /** The last write the heads hold, and the highest one they missed. */
  scopesSeq: number
  scopesFloor: number
  /** The scope's head: `null` when no write that keeps heads touched it. */
  head: number | null
}

/** What a held copy is worth against the heads: still the scope, behind by the log, or unknown. */
export type Freshness = 'fresh' | 'behind' | 'unknown'

/** Rows kept on one instance, across scopes, before the least recently used are dropped. */
export const defaultCopyRows = 200_000

export class ScopeCopies {
  private readonly held = new Map<string, HeldScope>()
  private epoch: string | undefined
  private generation: number | undefined
  private rows = 0
  /** What happened, for the log and the proofs. */
  readonly counts = { fresh: 0, refreshed: 0, whole: 0, dropped: 0, evicted: 0 }

  constructor(readonly limit: number = defaultCopyRows) {}

  /** Held rows, across scopes. */
  get size(): number {
    return this.rows
  }

  /** The scopes held, least recently used first. */
  scopes(): string[] {
    return [...this.held.keys()]
  }

  /** Drop every copy: a new epoch, generation, or a store switched under them. */
  clear(): void {
    this.counts.dropped += this.held.size
    this.held.clear()
    this.rows = 0
  }

  /** The copy held of a scope, as it is, without counting it as used. */
  peek(scope: string): HeldScope | undefined {
    return this.held.get(scope)
  }

  /** The copy of a scope, as of `head`, and how far it can be trusted. */
  check(scope: string, head: ScopeHead): { copy: HeldScope; freshness: Freshness } | undefined {
    if (head.epoch !== this.epoch || head.generation !== this.generation) {
      this.clear()
      this.epoch = head.epoch
      this.generation = head.generation
      return undefined
    }
    const copy = this.held.get(scope)
    if (copy === undefined) return undefined
    /* Used: the most recent at the end. */
    this.held.delete(scope)
    this.held.set(scope, copy)
    return { copy, freshness: freshnessOf(copy, head) }
  }

  /** Keep a scope read whole as of `readAt`, unless a newer copy of it is held. */
  keep(scope: string, readAt: number, rows: Map<string, Map<string, Entry>>): void {
    const old = this.held.get(scope)
    if (old !== undefined && old.readAt > readAt) return
    if (old !== undefined) this.forget(scope)
    const size = countOf(rows)
    if (size > this.limit) return
    this.held.set(scope, { scope, readAt, rows, size })
    this.rows += size
    this.evict()
  }

  /**
   * The rows of a copy brought to `readAt` by the rows read again by key: a
   * row still in the scope replaces the copy's, one that left it (moved, or
   * never stored) leaves. A copy is never changed once held (a command may
   * be reading it): the new rows are a new copy, kept unless a newer one is.
   */
  refresh(
    copy: HeldScope,
    readAt: number,
    asked: readonly (readonly [string, string])[],
    found: Map<string, Map<string, Entry>>,
  ): Map<string, Map<string, Entry>> {
    const rows = new Map(copy.rows)
    const fresh = new Set<string>()
    for (const [resource, key] of asked) {
      let table = rows.get(resource)
      if (!fresh.has(resource)) {
        table = new Map(table)
        rows.set(resource, table)
        fresh.add(resource)
      }
      const entry = found.get(resource)?.get(key)
      if (entry?.scope === copy.scope) table?.set(key, entry)
      else table?.delete(key)
    }
    this.keep(copy.scope, readAt, rows)
    return rows
  }

  private forget(scope: string): void {
    const copy = this.held.get(scope)
    if (copy === undefined) return
    this.held.delete(scope)
    this.rows -= copy.size
  }

  private evict(): void {
    for (const scope of this.held.keys()) {
      if (this.rows <= this.limit) return
      this.forget(scope)
      this.counts.evicted += 1
    }
  }
}

/**
 * Whether a copy read at `readAt` is still its scope. The heads are exact only
 * when they hold every write (`scopesSeq` at the head) and the copy was read
 * at or after the last write they missed (the floor); then a head at or below
 * the copy means no row of the scope changed since.
 */
export function freshnessOf(copy: HeldScope, head: ScopeHead): Freshness {
  if (head.scopesSeq !== head.seq || copy.readAt < head.scopesFloor) return 'unknown'
  if ((head.head ?? 0) <= copy.readAt) return 'fresh'
  return 'behind'
}

/** A scope asked for: its head, and the keys the log names for it after the copy held, if any. */
export type HeadRead = { head: ScopeHead; changed: [string, string][] }

/**
 * The store's head with each scope's, in one statement, and for each scope
 * a copy is held of (`since`, the copy's `readAt`) the rows the log says
 * changed in it after that, as `[resource, key]`. The log is never pruned
 * (a prune of it would have to raise `scopes_floor` past what it drops).
 */
export async function readHeads(
  db: Queryable,
  asked: readonly { scope: string; since: number | null }[],
): Promise<Map<string, HeadRead>> {
  const records = await db.query(
    `SELECT m.seq, m.epoch, m.typed_generation, m.scopes_seq, m.scopes_floor, w.scope, h.seq AS head,
            CASE WHEN w.since < 0 THEN NULL ELSE
              (SELECT json_agg(c.keys ORDER BY c.seq)::text FROM store_changes c
               WHERE c.seq > w.since AND w.scope = ANY(c.scopes)) END AS changed
     FROM store_meta m
     CROSS JOIN unnest($1::text[], $2::bigint[]) AS w(scope, since)
     LEFT JOIN scope_heads h ON h.scope = w.scope
     WHERE m.id = 1`,
    [pgArray(asked.map((one) => one.scope)), pgArray(asked.map((one) => String(one.since ?? -1)))],
  )
  const heads = new Map<string, HeadRead>()
  for (const record of records) {
    heads.set(text(record, 'scope'), {
      head: {
        seq: whole(record, 'seq'),
        epoch: text(record, 'epoch'),
        generation: whole(record, 'typed_generation'),
        scopesSeq: whole(record, 'scopes_seq'),
        scopesFloor: whole(record, 'scopes_floor'),
        head: record.head === null || record.head === undefined ? null : whole(record, 'head'),
      },
      changed: changedOf(record.changed),
    })
  }
  if (heads.size !== new Set(asked.map((one) => one.scope)).size) throw new Error('The store was not set up')
  return heads
}

/** The log's key lists, each a JSON `[resource, key]` list, as one list without repeats. */
function changedOf(changed: unknown): [string, string][] {
  if (typeof changed !== 'string') return []
  const lists: unknown = JSON.parse(changed)
  if (!Array.isArray(lists)) return []
  const asked = new Map<string, [string, string]>()
  for (const list of lists) {
    if (typeof list !== 'string') continue
    const pairs: unknown = JSON.parse(list)
    if (!Array.isArray(pairs)) continue
    for (const pair of pairs) {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') continue
      asked.set(`${pair[0]}\u0000${pair[1]}`, [pair[0], pair[1]])
    }
  }
  return [...asked.values()]
}

function countOf(rows: Map<string, Map<string, Entry>>): number {
  let size = 0
  for (const table of rows.values()) size += table.size
  return size
}
