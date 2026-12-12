import { resourceNames, type ResourceName, type Row } from '@repo/domain'
import {
  Need,
  type Answer,
  type Deletion,
  type Found,
  type Question,
  type ScopedCopy,
} from '@repo/mocks'
import { text, whole, type Param, type Queryable, type Row as Record_ } from './sql'
import { sqlFact } from './sql-facts'
import { sqlProbe } from './sql-probes'
import { canonical, deletionOf, pgArray, tableName, type Base, type Entry } from './typed-store'
import { deletionTables, processedTable } from './typed-tables'
import { readHeads, type HeadRead, type ScopeCopies } from './scoped-copies'

/*
 * The scoped runner's loads (C22.8 part 2, step 5, slice 1;
 * docs/design/notes/w25-handlers-move.md section 8): what a command asks
 * for, read from the typed tables in the transaction that holds its locks.
 * Each statement reads every table at once (one `UNION ALL`), and each row
 * read is kept as it is stored, its version and scope with it, removed rows
 * too: the plan checks the version of every row it writes against these.
 */

/** Every row read for one run, as stored, by resource and key. */
export type Loaded = Map<string, Map<string, Entry>>

/** What one statement found: the live rows, the tombstones among them. */
export type Read = { found: Found[]; deletions: Deletion[] }

const deletable: ReadonlySet<string> = new Set(Object.values(deletionTables))

/**
 * Read the rows of every table that `where` names a condition for, sharing
 * `params`, into `loaded`. A table `where` answers `null` for is not read.
 * `live` leaves removed rows out (a probe's candidates); otherwise they are
 * kept in `loaded`, with their version, and only the live ones are found.
 */
export async function load(
  db: Queryable,
  loaded: Loaded,
  where: (resource: ResourceName) => string | null,
  params: readonly Param[],
  live = false,
): Promise<Read> {
  const parts: string[] = []
  for (const resource of resourceNames) {
    const condition = where(resource)
    if (condition === null) continue
    const deletion = deletable.has(resource)
      ? 'deleted_by, deleted_at'
      : 'NULL::text AS deleted_by, NULL::timestamptz AS deleted_at'
    parts.push(
      `SELECT '${resource}'::text AS resource, key, version, gone, scope, body::text AS body, ${deletion}
       FROM ${tableName(resource)} WHERE (${condition})${live ? ' AND NOT gone' : ''}`,
    )
  }
  if (parts.length === 0) return { found: [], deletions: [] }
  return take(loaded, await db.query(parts.join('\nUNION ALL\n'), [...params]))
}

function isResourceName(name: string): name is ResourceName {
  return (resourceNames as readonly string[]).includes(name)
}

/** Keep rows as stored (a later read of a row is the same transaction's, so the same). */
function take(loaded: Loaded, records: readonly Record_[]): Read {
  const read: Read = { found: [], deletions: [] }
  for (const record of records) {
    const resource = text(record, 'resource')
    if (!isResourceName(resource)) continue
    const key = text(record, 'key')
    const gone = record.gone === true
    const body: unknown = JSON.parse(text(record, 'body'))
    const deletion = deletionOf(resource, key, record)
    let table = loaded.get(resource)
    if (table === undefined) loaded.set(resource, (table = new Map<string, Entry>()))
    table.set(key, {
      row: gone ? undefined : body,
      canonical: gone ? null : canonical(body),
      version: whole(record, 'version'),
      scope: text(record, 'scope'),
      deletion,
    })
    if (!gone) read.found.push({ resource, row: body as Row<ResourceName> })
    if (deletion !== undefined) read.deletions.push(deletion)
  }
  return read
}

function merged(...reads: readonly Read[]): Read {
  return {
    found: reads.flatMap((read) => read.found),
    deletions: reads.flatMap((read) => read.deletions),
  }
}

function rows(read: Read): Answer {
  return { kind: 'rows', rows: read.found, deletions: read.deletions }
}

/**
 * Answer a pass's questions, in order. Every row they ask for is read in one
 * statement (`Batch`, a `UNION ALL` whose rows carry the part that asked),
 * after one more for the heads of the scopes read through this instance's
 * copies; only probes and facts, which compute in SQL, take their own.
 */
export async function answer(
  db: Queryable,
  loaded: Loaded,
  questions: readonly Question[],
  copies?: ScopeCopies,
): Promise<Answer[]> {
  const heads = copies === undefined ? new Map<string, HeadRead>() : await headsOf(db, questions, copies)
  const batch = new Batch()
  const finish = questions.map((question) => ask(batch, loaded, question, copies, heads))
  await batch.run(db)
  const answers: Answer[] = []
  for (const [index, question] of questions.entries()) {
    if (question.kind === 'probe') {
      answers.push({ kind: 'probe', answer: await sqlProbe(db, loaded, question.ask) })
    } else if (question.kind === 'fact') {
      answers.push({ kind: 'fact', answer: await sqlFact(db, loaded, question.ask) })
    } else {
      const done = finish[index]
      if (done === undefined) throw new Error('No answer planned')
      answers.push(done())
    }
  }
  return answers
}

async function headsOf(
  db: Queryable,
  questions: readonly Question[],
  copies: ScopeCopies,
): Promise<Map<string, HeadRead>> {
  const scopes = [
    ...new Set(questions.flatMap((question) => (question.kind === 'extent' ? [question.scope] : []))),
  ]
  if (scopes.length === 0) return new Map()
  return await readHeads(
    db,
    scopes.map((scope) => ({ scope, since: copies.peek(scope)?.readAt ?? null })),
  )
}

/**
 * Put a question's reads in the batch; what it returns answers it once the
 * batch ran. Probes and facts read after it, in the order asked.
 */
function ask(
  batch: Batch,
  loaded: Loaded,
  question: Question,
  copies: ScopeCopies | undefined,
  heads: ReadonlyMap<string, HeadRead>,
): () => Answer {
  switch (question.kind) {
    case 'keys': {
      const part = batch.rows((p) => {
        const keys = p(pgArray(question.keys))
        return () => `key = ANY(${keys}::text[])`
      })
      return () => rows(part.into(loaded))
    }
    case 'processed': {
      const part = batch.processed(question.commandId)
      return () => ({ kind: 'processed', done: part.found() })
    }
    case 'person': {
      const part = person(batch, question.id)
      return () => rows(part.into(loaded))
    }
    case 'memberships': {
      const part = batch.rows((p) => {
        const ids = p(pgArray(question.ids))
        return (resource) => (resource === 'players' ? `body->>'membershipId' = ANY(${ids}::text[])` : null)
      })
      return () => rows(part.into(loaded))
    }
    case 'extent':
      return extent(batch, loaded, question.scope, copies, heads.get(question.scope))
    case 'probe':
    case 'fact':
      return () => {
        throw new Error('Probes and facts are answered after the batch')
      }
  }
}

/**
 * A person's part: their Person, every Player that is them (by id, or
 * linked), every row of their own scopes (`p:`), and the invitations to any
 * of them, which sit in the inviting group's scope. The Players that are
 * them are found by a subquery of the same statement.
 */
function person(batch: Batch, id: string): Part {
  return batch.rows((p, named) => {
    const self = p(id)
    const selves = named(
      `SELECT ${self}::text AS id UNION ALL
       SELECT key FROM ${tableName('players')} WHERE body->>'personId' = ${self} AND NOT gone`,
    )
    const own = `scope IN (SELECT 'p:' || id FROM ${selves})`
    return (resource) => {
      if (resource === 'people') return `(key = ${self} OR ${own})`
      if (resource === 'players') return `(key = ${self} OR body->>'personId' = ${self} OR ${own})`
      if (resource === 'groupInvitations') return `(${own} OR body->>'playerId' IN (SELECT id FROM ${selves}))`
      return own
    }
  })
}

/**
 * Every row of a stored scope. A group's also takes the bookings it asked
 * for (stored in their venue's scope); a club's, the venues it runs (each
 * its own scope). With copies, the scope's own rows come from this
 * instance's copy when the heads say it is still the scope, from the copy
 * and the rows the log names when they say it is behind, and are read whole
 * otherwise (`scoped-copies.ts`); what it takes from other scopes is read
 * each time, since those rows are other scopes' to copy.
 */
function extent(
  batch: Batch,
  loaded: Loaded,
  scope: string,
  copies: ScopeCopies | undefined,
  read: HeadRead | undefined,
): () => Answer {
  const id = scope.slice(2)
  const side = batch.rows((p) => {
    const self = p(scope)
    const other = p(id)
    return (resource) => {
      if (scope.startsWith('g:') && resource === 'bookings') return `group_id = ${other} AND scope <> ${self}`
      if (scope.startsWith('c:') && resource === 'venues') {
        return `body#>>'{claim,kind}' = 'claimed' AND body#>>'{claim,clubId}' = ${other} AND scope <> ${self}`
      }
      return null
    }
  })
  if (copies === undefined || read === undefined) {
    const own = wholeScope(batch, scope)
    return () => rows(merged(own.into(loaded), side.into(loaded)))
  }
  const held = copies.check(scope, read.head)
  if (held?.freshness === 'fresh') {
    copies.counts.fresh += 1
    const own = held.copy.rows
    return () => rows(merged(takeHeld(loaded, own), side.into(loaded)))
  }
  if (held?.freshness === 'behind') {
    const { copy } = held
    const resources = new Set(read.changed.map(([resource]) => resource))
    const keys = [...new Set(read.changed.map(([, key]) => key))]
    const changed = batch.rows((p) => {
      const asked = p(pgArray(keys))
      return (resource) => (resources.has(resource) ? `key = ANY(${asked}::text[])` : null)
    })
    return () => {
      const found: Loaded = new Map()
      changed.into(found)
      const own = copies.refresh(copy, read.head.seq, read.changed, found)
      copies.counts.refreshed += 1
      return rows(merged(takeHeld(loaded, own), side.into(loaded)))
    }
  }
  const own = wholeScope(batch, scope)
  return () => {
    const mine: Loaded = new Map()
    own.into(mine)
    copies.keep(scope, read.head.seq, mine)
    copies.counts.whole += 1
    return rows(merged(takeHeld(loaded, mine), side.into(loaded)))
  }
}

/** A part reading every row stored in a scope. */
function wholeScope(batch: Batch, scope: string): Part {
  return batch.rows((p) => {
    const self = p(scope)
    return () => `scope = ${self}`
  })
}

/** One part of a batch: the rows it read, once the batch ran. */
type Part = { into: (loaded: Loaded) => Read }

/**
 * The reads of one pass as one statement: each part a condition per table,
 * every row tagged with the part that read it, parameters numbered across
 * the parts.
 */
class Batch {
  private readonly params: Param[] = []
  private readonly selects: string[] = []
  /** Subqueries the parts share, read once each (`WITH`). */
  private readonly named: string[] = []
  private readonly byPart = new Map<number, Record_[]>()
  private ran = false

  /** A part reading, from each table `where` names a condition for, the rows it matches. */
  rows(
    conditions: (
      param: (value: Param) => string,
      named: (query: string) => string,
    ) => (resource: ResourceName) => string | null,
  ): Part {
    const tag = this.selects.length
    const params = this.params.length
    const named = this.named.length
    const where = conditions(
      (value) => {
        this.params.push(value)
        return `$${String(this.params.length)}`
      },
      (query) => {
        const name = `shared_${String(this.named.length)}`
        this.named.push(`${name} AS MATERIALIZED (${query})`)
        return name
      },
    )
    const parts: string[] = []
    for (const resource of resourceNames) {
      const condition = where(resource)
      if (condition === null) continue
      const deletion = deletable.has(resource)
        ? 'deleted_by, deleted_at'
        : 'NULL::text AS deleted_by, NULL::timestamptz AS deleted_at'
      parts.push(
        `SELECT ${String(tag)} AS part, '${resource}'::text AS resource, key, version, gone, scope, body::text AS body, ${deletion}
         FROM ${tableName(resource)} WHERE (${condition})`,
      )
    }
    /* A part no table reads takes its parameters back: Postgres refuses one it cannot type. */
    if (parts.length === 0) {
      this.params.length = params
      this.named.length = named
    }
    this.selects.push(parts.join('\nUNION ALL\n'))
    return { into: (loaded) => take(loaded, this.of(tag)) }
  }

  /** A part that finds whether a command was done: one row if it was. */
  processed(commandId: string): { found: () => boolean } {
    const tag = this.selects.length
    this.params.push(commandId)
    this.selects.push(
      `SELECT ${String(tag)} AS part, NULL::text AS resource, command_id AS key, NULL::integer AS version,
              NULL::boolean AS gone, NULL::text AS scope, NULL::text AS body, NULL::text AS deleted_by,
              NULL::timestamptz AS deleted_at
       FROM ${processedTable} WHERE command_id = $${String(this.params.length)}`,
    )
    return { found: () => this.of(tag).length > 0 }
  }

  async run(db: Queryable): Promise<void> {
    const selects = this.selects.filter((select) => select !== '')
    const shared = this.named.length === 0 ? '' : `WITH ${this.named.join(',\n')}\n`
    const records =
      selects.length === 0 ? [] : await db.query(shared + selects.join('\nUNION ALL\n'), [...this.params])
    for (const record of records) {
      const tag = whole(record, 'part')
      const list = this.byPart.get(tag)
      if (list === undefined) this.byPart.set(tag, [record])
      else list.push(record)
    }
    this.ran = true
  }

  private of(tag: number): Record_[] {
    if (!this.ran) throw new Error('The batch has not run')
    return this.byPart.get(tag) ?? []
  }
}

/** Rows held, into the run's: the live ones found, their tombstones with them. */
function takeHeld(loaded: Loaded, held: Map<string, Map<string, Entry>>): Read {
  const read: Read = { found: [], deletions: [] }
  for (const [resource, table] of held) {
    if (!isResourceName(resource)) continue
    let into = loaded.get(resource)
    if (into === undefined) loaded.set(resource, (into = new Map<string, Entry>()))
    for (const [key, entry] of table) {
      into.set(key, entry)
      if (entry.row !== undefined) read.found.push({ resource, row: entry.row as Row<ResourceName> })
      if (entry.deletion !== undefined) read.deletions.push(entry.deletion)
    }
  }
  return read
}

/**
 * The run's rows as the plan reads them (`changesOf`, `effectOf`). A key
 * never read throws `Need`, as does a scan that must be whole (a group's
 * ledger, a person's Players) when that part was not read whole: the run
 * asks and plans again, and never takes an unread row for an absent one.
 */
export function scopedBase(loaded: Loaded, copy: ScopedCopy): Base {
  return {
    entry(resource, key) {
      const found = loaded.get(resource)?.get(key)
      if (found !== undefined) return found
      if (copy.keysKnown.has(key)) return undefined
      throw new Need([{ kind: 'keys', keys: [key] }])
    },
    entries: (resource) => loaded.get(resource) ?? [],
    processed: (commandId) => copy.wasProcessed(commandId),
    whole(part) {
      const question: Question =
        part.kind === 'group'
          ? { kind: 'extent', scope: `g:${part.id}` }
          : { kind: 'person', id: part.id }
      if (!copy.has(question)) throw new Need([question])
    },
  }
}
