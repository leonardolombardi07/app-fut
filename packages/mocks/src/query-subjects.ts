import {
  ageDayOf,
  competitionPlaces,
  groupOfCupsHead,
  Instant,
  placeList,
  queries,
  rowKey,
  sessionPlaces,
  subjectKey,
  subjectOf,
  type QueryReader,
  type ResourceName,
  type Row,
  type SubjectKey,
  sourceQuery,
} from '@repo/domain'
import { type Db } from './db'
import { answerQuery, type QueryResponse } from './queries'
import { openAll, type RowsBy, type SubjectReader, type SubjectSource } from './subjects'

/*
 * Named queries read by subject (data-loading.md section 15): a query that
 * names the subjects it reads (`reads` in `@repo/domain` `queries.ts`) is
 * answered from those subjects' rows alone, read at one moment, and carries
 * an `ETag` of their versions. A device that sends the `ETag` it holds is
 * told `304` from the versions and the reader alone, before any row is read.
 * Shared by the mock and the API, as the subjects are.
 */

/**
 * A named query's answer with its tag and the subjects it read (`readsHeader`),
 * or "what you hold is current".
 */
export type TaggedQueryResponse =
  | (QueryResponse & { etag?: string; reads?: readonly string[] })
  | { status: 304; etag: string; reads: readonly string[]; body?: undefined }

type QueryTag = { etag: string; keys: readonly SubjectKey[] }

type TaggedSpec = {
  input: { safeParse: (value: unknown) => { success: boolean; data?: unknown } }
} & {
  reads?: (input: never, reader: QueryReader) => readonly SubjectKey[]
  unopened?: (input: never, reader: QueryReader) => 'own' | 'skip'
}

function parsedFor(name: string, input: unknown): { spec: TaggedSpec; input: unknown } | undefined {
  if (!(name in queries)) return undefined
  const spec: TaggedSpec = queries[name as keyof typeof queries]
  if (spec.reads === undefined) return undefined
  const parsed = spec.input.safeParse(input ?? {})
  return parsed.success ? { spec, input: parsed.data } : undefined
}

/** The heads a content-tagged query follows (`follows` in the registry), or undefined: it is not one. */
function followsOf(name: string, body: unknown): readonly string[] | undefined {
  if (!(name in queries)) return undefined
  const spec: { follows?: (output: never) => readonly string[] } =
    queries[name as keyof typeof queries]
  return spec.follows?.(body as never)
}

/**
 * Tag an answer read by no subject by its content (`follows`): a device that
 * holds the same answer is told `304`, and the heads it follows travel as its
 * `readsHeader`. The answer is read in full either way: what is saved is the
 * bytes, and the screen keeping the object it holds. A refusal goes untagged.
 */
export async function contentTagged(
  name: string,
  answered: QueryResponse,
  ifNoneMatch: string | null,
): Promise<TaggedQueryResponse> {
  if (answered.status !== 200) return answered
  const reads = followsOf(name, answered.body.result)
  if (reads === undefined) return answered
  const text = JSON.stringify(canonical(answered.body))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const hex = [...new Uint8Array(digest).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  const etag = `"c${String(revisionOf(name))}.${hex}"`
  if (holds(ifNoneMatch, etag)) return { status: 304, etag, reads }
  return { ...answered, etag, reads }
}

/** Whether a query names its subjects and this input is valid: then it is answered by subject. */
export function isTaggedQuery(name: string, input: unknown): boolean {
  return parsedFor(name, input) !== undefined
}

/** The subjects a query reads for this input and reader, or undefined: it names none, or the input is not valid. */
export function queryReads(
  name: string,
  input: unknown,
  reader: QueryReader,
): readonly SubjectKey[] | undefined {
  const found = parsedFor(name, input)
  return found?.spec.reads?.(found.input as never, reader)
}

/** Keys in one order at every depth, so one input always reads as one text. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, inner]) => [key, canonical(inner)]),
  )
}

/**
 * The parsed input as it goes in a tag: 128 bits of its SHA-256, so two inputs
 * never share a tag and a long list of ids never makes a long header.
 */
async function inputPart(name: string, input: unknown): Promise<string> {
  const text = JSON.stringify(canonical(parsedFor(name, input)?.input ?? null))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** What a query does with a subject the reader cannot open (`unopened` in the registry). */
function unopenedOf(name: string, input: unknown, reader: QueryReader): 'own' | 'skip' | undefined {
  const found = parsedFor(name, input)
  return found?.spec.unopened?.(found.input as never, reader)
}

function revisionOf(name: string): number {
  const spec: { revision?: number } = queries[name as keyof typeof queries]
  return spec.revision ?? 0
}

function countsDays(name: string): boolean {
  const spec: { days?: true } = queries[name as keyof typeof queries]
  return spec.days === true
}

/** The day an `ages` query's answer is good for, or nothing: who is a minor turns with the calendar. */
function agePart(name: string, now: Date): string[] {
  const spec: { ages?: true } = queries[name as keyof typeof queries]
  return spec.ages === true ? [ageDayOf(Instant.parse(now.toISOString()))] : []
}

/**
 * The `ETag` of a query's answer for this reader: the store's epoch, the
 * query's revision, its input (a view of the caixa, another group), who asks (an answer holds their own balance or their own
 * charges), each subject's version and the reader's `access` to it. Versions
 * only rise, so two different answers never share a tag. Undefined where the
 * reader may not open one of the subjects: the answer is a refusal, untagged.
 */
async function tagOf(
  source: SubjectSource,
  reader: SubjectReader,
  name: string,
  input: unknown,
  keys: readonly SubjectKey[],
  now: Date,
): Promise<QueryTag | undefined> {
  /* A `cups:` head is a version alone: who may ask is decided by the subjects read beside it. */
  const subjects = keys.filter((key) => groupOfCupsHead(key) === undefined)
  if (subjects.length === 0) return undefined
  const [heads, opened] = await Promise.all([source.heads(keys), openAll(source, reader, subjects)])
  const openedBy = new Map(subjects.map((key, index) => [key, opened[index]]))
  const unopened = unopenedOf(name, input, {
    person: reader.person,
    groups: [...reader.standing.keys()],
  })
  const kept: SubjectKey[] = []
  const access: string[] = []
  for (const key of keys) {
    /* A head is kept where its group's core is (opened, or read for the reader's own rows). */
    const cups = groupOfCupsHead(key)
    if (cups !== undefined) {
      const core = subjectKey('core', cups)
      const read = openedBy.get(core)
      const own = reader.standing.get(cups)
      if (read !== undefined || (openedBy.has(core) && unopened === 'own' && own !== undefined)) {
        kept.push(key)
      } else if (unopened === undefined) return undefined
      continue
    }
    const open = openedBy.get(key)
    if (open !== undefined) {
      kept.push(key)
      access.push(open.access)
      continue
    }
    /*
     * Read rule 2: their own rows of a group they left or played in from
     * outside. Read for them alone, the subject never opened; its version
     * still makes the tag, so a corrected day there is told.
     */
    const ref = subjectOf(key)
    const standing = ref === undefined ? undefined : reader.standing.get(ref.id)
    if (unopened === 'own' && standing !== undefined && ref?.kind !== 'me') {
      kept.push(key)
      access.push(`own-${standing}`)
      continue
    }
    if (unopened === undefined) return undefined
  }
  const versions = kept.map((key) => String(heads.get(key) ?? 0))
  const parts = [
    name,
    String(revisionOf(name)),
    await inputPart(name, input),
    source.epoch,
    reader.person,
    /* Which subjects were read, where some were skipped: the versions alone would not say. */
    ...(kept.length === keys.length ? [] : kept),
    ...agePart(name, now),
    ...versions,
    ...access,
  ]
  return { etag: `"${parts.join('.')}"`, keys: kept }
}

/** A device's `If-None-Match`: whether it names this tag (a list, or `*`, as HTTP allows). */
function holds(ifNoneMatch: string | null, etag: string): boolean {
  if (ifNoneMatch === null) return false
  return ifNoneMatch
    .split(',')
    .map((tag) => tag.trim().replace(/^W\//, ''))
    .some((tag) => tag === etag || tag === '*')
}

/**
 * The store as far as the query reads it: the rows of its subjects, the
 * People those rows' Players are, and the reader's own Players and Person
 * (who asks). Read only: a query never writes.
 */
function sliceDb(rows: RowsBy): Db {
  const tables = new Map<ResourceName, Map<string, unknown>>()
  for (const [resource, list] of rows) {
    const table = new Map<string, unknown>()
    for (const row of list) table.set(rowKey(resource, row as never), row)
    tables.set(resource, table)
  }
  function refused(): never {
    throw new Error('A query reads; it never writes')
  }
  return {
    rows: <Name extends ResourceName>(name: Name) =>
      [...(tables.get(name)?.values() ?? [])] as Row<Name>[],
    get: <Name extends ResourceName>(name: Name, key: string) =>
      tables.get(name)?.get(key) as Row<Name> | undefined,
    put: refused,
    remove: refused,
    wasProcessed: () => false,
    markProcessed: refused,
    /* The source left out what a deletion hides. */
    deletions: () => [],
    deletion: () => undefined,
    markDeleted: refused,
    unmarkDeleted: refused,
    sync() {
      /* One moment's rows: nothing to take in. */
    },
    commit: refused,
  }
}

function merge(into: RowsBy, rows: RowsBy): void {
  for (const [resource, list] of rows) into.set(resource, [...(into.get(resource) ?? []), ...list])
}

/** The rows a query's subjects hold, with the People and the reader's own rows they need. */
async function sliceOf(
  source: SubjectSource,
  reader: SubjectReader,
  keys: readonly SubjectKey[],
  days: boolean,
): Promise<RowsBy> {
  const refs = keys.flatMap((key) => {
    const ref = subjectOf(key)
    return ref === undefined ? [] : [ref]
  })
  const rows: RowsBy = new Map()
  for (const held of await source.rows(refs)) merge(rows, held)
  /* A history's projections count its finished days, whose rows stay in each day. */
  if (days) {
    for (const ref of refs) {
      if (ref.kind === 'history') merge(rows, await source.historyDays(ref.id))
    }
  }
  /* A group's championship games, counted by a query that reads its `cups:` head. */
  for (const key of keys) {
    const group = groupOfCupsHead(key)
    if (group !== undefined) merge(rows, await source.cupGames(group))
  }
  /* A row held by two subjects counts once. */
  for (const [resource, list] of rows) {
    rows.set(resource, [
      ...new Map(list.map((row) => [rowKey(resource, row as never), row])).values(),
    ])
  }
  const persons = new Set<string>([reader.person])
  for (const player of (rows.get('players') ?? []) as Row<'players'>[]) {
    if (player.personId !== undefined) persons.add(player.personId)
  }
  const have = new Set<string>(
    ((rows.get('players') ?? []) as Row<'players'>[]).map((row) => row.id),
  )
  const own = [...reader.selves].filter((id) => !have.has(id)).sort()
  /* Where the slice's days and championships are played: a venue is the directory's, named beside them. */
  const places = new Set<string>()
  for (const session of (rows.get('sessions') ?? []) as Row<'sessions'>[]) {
    for (const use of placeList(sessionPlaces(session))) places.add(use.venueId)
  }
  for (const competition of (rows.get('competitions') ?? []) as Row<'competitions'>[]) {
    for (const use of placeList(competitionPlaces(competition))) places.add(use.venueId)
  }
  const extra = await source.byKeys(
    new Map<ResourceName, readonly string[]>([
      ['people', [...persons].sort()],
      ['players', own],
      ['venues', [...places].sort()],
    ]),
  )
  merge(rows, extra)
  return rows
}

/**
 * Answer a query that names its subjects (`queryReads`): `304` when the
 * device holds the current tag, else the answer from those subjects' rows,
 * with its tag. `answer` computes it from the slice; the mock passes its whole
 * store instead, which is how the parity run proves the slice is enough.
 */
export async function answerQueryBySubject(
  source: SubjectSource,
  reader: SubjectReader,
  asked: string,
  input: unknown,
  ifNoneMatch: string | null,
  now: Date,
  whole?: Db,
): Promise<TaggedQueryResponse> {
  /* A page copy is answered as its source (`sourceQuery`), tagged as it. */
  const name = sourceQuery(asked)
  const keys =
    queryReads(name, input, { person: reader.person, groups: [...reader.standing.keys()] }) ?? []
  const tag = keys.length === 0 ? undefined : await tagOf(source, reader, name, input, keys, now)
  if (tag !== undefined && holds(ifNoneMatch, tag.etag)) {
    return { status: 304, etag: tag.etag, reads: tag.keys }
  }
  /* Refused: only what the reader may open is read, so the query refuses as it does today. */
  const opened = tag === undefined ? [] : tag.keys
  const db = whole ?? sliceDb(await sliceOf(source, reader, opened, countsDays(name)))
  const answered = answerQuery(db, now, name, input, reader.person)
  return answered.status === 200 && tag !== undefined
    ? { ...answered, etag: tag.etag, reads: tag.keys }
    : answered
}
