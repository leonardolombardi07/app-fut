import { resourceNames, type ResourceName, type Row } from '@repo/domain'
import {
  Need,
  type Answer,
  type Deletion,
  type Found,
  type Question,
  type ScopedCopy,
} from '@repo/rules'
import { text, whole, type Param, type Queryable, type Row as Record_ } from './sql'
import { heldFact, sqlFact } from './sql-facts'
import { sqlProbe } from './sql-probes'
import {
  canonical,
  deletionOf,
  pgArray,
  storedForms,
  tableName,
  type Base,
  type Entry,
} from './typed-store'
import { deletionTables, processedTable } from './typed-tables'
import { readHeads, type RunStart, type ScopeCopies, type ScopeHead } from './scoped-copies'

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
 * statement (`Batch`, a `UNION ALL` whose rows carry the part that asked).
 * The heads the copies are judged by come from the statement the run checked
 * the store's head with (`readStart`): another statement reads heads only
 * for a scope it did not cover whose copy is held. Probes and facts, which
 * compute in SQL, take their own.
 */
export async function answer(
  db: Queryable,
  loaded: Loaded,
  questions: readonly Question[],
  copies?: ScopeCopies,
  start?: RunStart,
  isWhole: (scope: string) => boolean = () => false,
): Promise<Answer[]> {
  const using = copies === undefined || start === undefined ? undefined : { copies, start }
  if (using !== undefined) await headsOf(db, questions, using)
  const batch = new Batch()
  const finish = questions.map((question) => ask(batch, loaded, question, using))
  await batch.run(db)
  const answers: Answer[] = []
  for (const [index, question] of questions.entries()) {
    if (question.kind === 'probe') {
      answers.push({ kind: 'probe', answer: await sqlProbe(db, loaded, question.ask) })
    } else if (question.kind === 'fact') {
      answers.push({
        kind: 'fact',
        answer:
          heldFact(loaded, isWhole, question.ask) ?? (await sqlFact(db, loaded, question.ask)),
      })
    } else {
      const done = finish[index]
      if (done === undefined) throw new Error('No answer planned')
      answers.push(done())
    }
  }
  return answers
}

/** The copies and what the run read with its head. */
type Using = { copies: ScopeCopies; start: RunStart }

/** Read the heads of the extents asked that the start did not cover and whose copy is held. */
async function headsOf(
  db: Queryable,
  questions: readonly Question[],
  { copies, start }: Using,
): Promise<void> {
  const scopes = [
    ...new Set(
      questions.flatMap((question) =>
        question.kind === 'extent' &&
        !start.heads.has(question.scope) &&
        copies.peek(question.scope) !== undefined
          ? [question.scope]
          : [],
      ),
    ),
  ]
  if (scopes.length === 0) return
  const read = await readHeads(
    db,
    scopes.map((scope) => ({ scope, since: copies.peek(scope)?.readAt ?? null })),
  )
  for (const [scope, head] of read) start.heads.set(scope, head)
}

/**
 * Put a question's reads in the batch; what it returns answers it once the
 * batch ran. Probes and facts read after it, in the order asked.
 */
function ask(
  batch: Batch,
  loaded: Loaded,
  question: Question,
  using: Using | undefined,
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
      const selves = using?.start.selves.get(question.id)
      if (using !== undefined && selves !== undefined)
        return copiedPerson(batch, loaded, question.id, selves, using)
      const part = person(batch, question.id)
      return () => rows(part.into(loaded))
    }
    case 'memberships': {
      const part = batch.rows((p) => {
        const ids = p(pgArray(question.ids))
        return (resource) =>
          resource === 'players' ? `body->>'membershipId' = ANY(${ids}::text[])` : null
      })
      return () => rows(part.into(loaded))
    }
    case 'extent':
      return extent(batch, loaded, question.scope, using)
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
      /* With the Players held aside while their erasure waits, never acting as them (C27.14). */
      if (resource === 'players')
        return `(key = ${self} OR body->>'personId' = ${self} OR body->>'erasureHold' = ${self} OR ${own})`
      if (resource === 'groupInvitations')
        return `(${own} OR body->>'playerId' IN (SELECT id FROM ${selves}))`
      return own
    }
  })
}

/**
 * The same part when the run's start learnt which Players are the person
 * (`selves`, the person first): the rows outside their own scopes are read,
 * and each own scope comes through the copies like a group's.
 */
function copiedPerson(
  batch: Batch,
  loaded: Loaded,
  id: string,
  selves: readonly string[],
  using: Using,
): () => Answer {
  const outside = batch.rows((p) => {
    const self = p(id)
    const all = p(pgArray(selves))
    return (resource) => {
      if (resource === 'people') return `key = ${self}`
      if (resource === 'players')
        return `(key = ${self} OR body->>'personId' = ${self} OR body->>'erasureHold' = ${self})`
      if (resource === 'groupInvitations') return `body->>'playerId' = ANY(${all}::text[])`
      return null
    }
  })
  const own = selves.map((self) => ownOf(batch, `p:${self}`, using))
  return () => rows(merged(outside.into(loaded), ...own.map((part) => part(loaded))))
}

/**
 * Every row of a stored scope. A group's also takes the bookings it asked
 * for (stored in their venue's scope); a club's, the venues it runs (each
 * its own scope): those are read each time, since they are other scopes' to
 * copy. The scope's own rows come through the copies (`ownOf`).
 */
function extent(
  batch: Batch,
  loaded: Loaded,
  scope: string,
  using: Using | undefined,
): () => Answer {
  const id = scope.slice(2)
  const side = batch.rows((p) => {
    const self = p(scope)
    const other = p(id)
    return (resource) => {
      if (scope.startsWith('g:') && resource === 'bookings')
        return `group_id = ${other} AND scope <> ${self}`
      if (scope.startsWith('c:') && resource === 'venues') {
        return `body#>>'{claim,kind}' = 'claimed' AND body#>>'{claim,clubId}' = ${other} AND scope <> ${self}`
      }
      return null
    }
  })
  if (using === undefined) {
    const own = wholeScope(batch, scope)
    return () => rows(merged(own.into(loaded), side.into(loaded)))
  }
  const own = ownOf(batch, scope, using)
  return () => rows(merged(own(loaded), side.into(loaded)))
}

/**
 * A scope's own rows through this instance's copies: the copy when its head
 * says it is still the scope, the copy and the rows the log names when it is
 * behind, the scope read whole (and kept) otherwise. A scope whose head was
 * not read had no copy held when asked; it is read whole, and kept as of the
 * run's head, which is never later than the rows.
 */
function ownOf(batch: Batch, scope: string, { copies, start }: Using): (loaded: Loaded) => Read {
  const read = start.heads.get(scope)
  const held = read === undefined ? undefined : copies.check(scope, read.head)
  if (read !== undefined && held?.freshness === 'fresh') {
    copies.counts.fresh += 1
    const own = held.copy.rows
    return (loaded) => takeHeld(loaded, own)
  }
  const changed = read?.changed ?? null
  if (read !== undefined && held?.freshness === 'behind' && changed !== null) {
    const { copy } = held
    const resources = new Set(changed.map(([resource]) => resource))
    const keys = [...new Set(changed.map(([, key]) => key))]
    const again = batch.rows((p) => {
      const asked = p(pgArray(keys))
      return (resource) => (resources.has(resource) ? `key = ANY(${asked}::text[])` : null)
    })
    return (loaded) => {
      const found: Loaded = new Map()
      again.into(found)
      const own = copies.refresh(copy, read.head.seq, changed, found)
      copies.counts.refreshed += 1
      return takeHeld(loaded, own)
    }
  }
  const head: ScopeHead = read?.head ?? start.head
  if (read === undefined) copies.align(head)
  const all = wholeScope(batch, scope)
  return (loaded) => {
    const mine: Loaded = new Map()
    all.into(mine)
    copies.keep(scope, head.seq, mine)
    copies.counts.whole += 1
    return takeHeld(loaded, mine)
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
    this.params.push(pgArray(storedForms(commandId)))
    this.selects.push(
      `SELECT ${String(tag)} AS part, NULL::text AS resource, command_id AS key, NULL::integer AS version,
              NULL::boolean AS gone, NULL::text AS scope, NULL::text AS body, NULL::text AS deleted_by,
              NULL::timestamptz AS deleted_at
       FROM ${processedTable} WHERE command_id = ANY($${String(this.params.length)}::text[])`,
    )
    return { found: () => this.of(tag).length > 0 }
  }

  async run(db: Queryable): Promise<void> {
    const selects = this.selects.filter((select) => select !== '')
    const shared = this.named.length === 0 ? '' : `WITH ${this.named.join(',\n')}\n`
    const records =
      selects.length === 0
        ? []
        : await db.query(shared + selects.join('\nUNION ALL\n'), [...this.params])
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
      if (entry.row !== undefined)
        read.found.push({ resource, row: entry.row as Row<ResourceName> })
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
