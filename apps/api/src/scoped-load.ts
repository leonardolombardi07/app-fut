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

/** Answer a run's questions, in order, each with one or two statements. */
export async function answer(
  db: Queryable,
  loaded: Loaded,
  questions: readonly Question[],
): Promise<Answer[]> {
  const answers: Answer[] = []
  for (const question of questions) answers.push(await answerOne(db, loaded, question))
  return answers
}

async function answerOne(db: Queryable, loaded: Loaded, question: Question): Promise<Answer> {
  switch (question.kind) {
    case 'keys':
      return rows(await load(db, loaded, () => 'key = ANY($1::text[])', [pgArray(question.keys)]))
    case 'processed': {
      const [done] = await db.query(
        `SELECT 1 AS done FROM ${processedTable} WHERE command_id = $1`,
        [question.commandId],
      )
      return { kind: 'processed', done: done !== undefined }
    }
    case 'person':
      return rows(await person(db, loaded, question.id))
    case 'memberships':
      return rows(
        await load(
          db,
          loaded,
          (resource) => (resource === 'players' ? `body->>'membershipId' = ANY($1::text[])` : null),
          [pgArray(question.ids)],
        ),
      )
    case 'extent':
      return rows(await extent(db, loaded, question.scope))
    case 'probe':
      return { kind: 'probe', answer: await sqlProbe(db, loaded, question.ask) }
    case 'fact':
      return { kind: 'fact', answer: await sqlFact(db, loaded, question.ask) }
  }
}

/**
 * A person's part: their Person, every Player that is them (by id, or
 * linked), every row of their own scopes (`p:`), and the invitations to any
 * of them, which sit in the inviting group's scope.
 */
async function person(db: Queryable, loaded: Loaded, id: string): Promise<Read> {
  const selves = await load(
    db,
    loaded,
    (resource) =>
      resource === 'people'
        ? 'key = $1'
        : resource === 'players'
          ? `(key = $1 OR body->>'personId' = $1)`
          : null,
    [id],
  )
  const ids = new Set<string>([id])
  for (const found of selves.found) {
    if (found.resource === 'players') ids.add((found.row as Row<'players'>).id)
  }
  const own = await load(
    db,
    loaded,
    (resource) =>
      resource === 'groupInvitations'
        ? `(scope = ANY($1::text[]) OR body->>'playerId' = ANY($2::text[]))`
        : 'scope = ANY($1::text[])',
    [pgArray([...ids].map((self) => `p:${self}`)), pgArray([...ids])],
  )
  return merged(selves, own)
}

/**
 * Every row of a stored scope. A group's also takes the bookings it asked
 * for (stored in their venue's scope); a club's, the venues it runs (each
 * its own scope).
 */
async function extent(db: Queryable, loaded: Loaded, scope: string): Promise<Read> {
  const id = scope.slice(2)
  if (scope.startsWith('g:')) {
    return await load(
      db,
      loaded,
      (resource) => (resource === 'bookings' ? '(scope = $1 OR group_id = $2)' : 'scope = $1'),
      [scope, id],
    )
  }
  if (scope.startsWith('c:')) {
    return await load(
      db,
      loaded,
      (resource) =>
        resource === 'venues'
          ? `(scope = $1 OR (body#>>'{claim,kind}' = 'claimed' AND body#>>'{claim,clubId}' = $2))`
          : 'scope = $1',
      [scope, id],
    )
  }
  return await load(db, loaded, () => 'scope = $1', [scope])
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
