import {
  cupsGroupOf,
  queries,
  rowKey,
  subjectKey,
  subjectOf,
  type QueryReader,
  type ResourceName,
  type Row,
  type SubjectKey,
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

/** A named query's answer with its tag, or "what you hold is current". */
export type TaggedQueryResponse =
  (QueryResponse & { etag?: string }) | { status: 304; etag: string; body?: undefined }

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

/** The parsed input as it goes in a tag: two inputs never share one (URI-encoded, so no quote or space). */
function inputPart(name: string, input: unknown): string {
  return encodeURIComponent(JSON.stringify(canonical(parsedFor(name, input)?.input ?? null)))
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
): Promise<QueryTag | undefined> {
  const [heads, opened] = await Promise.all([source.heads(keys), openAll(source, reader, keys)])
  const unopened = unopenedOf(name, input, {
    person: reader.person,
    groups: [...reader.standing.keys()],
  })
  const kept: SubjectKey[] = []
  const access: string[] = []
  /* A `cups:` version is read as its group's core is. */
  for (const [index, open] of opened.entries()) {
    const key = keys[index]
    if (key === undefined) continue
    const cups = cupsGroupOf(key)
    if (cups !== undefined) {
      const core = keys.indexOf(subjectKey('core', cups))
      const read = opened[core]
      const own = reader.standing.get(cups)
      if (read !== undefined) {
        kept.push(key)
        access.push(read.access)
      } else if (core >= 0 && unopened === 'own' && own !== undefined) {
        kept.push(key)
        access.push(`own-${own}`)
      } else if (unopened === undefined) return undefined
      continue
    }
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
    inputPart(name, input),
    source.epoch,
    reader.person,
    /* Which subjects were read, where some were skipped: the versions alone would not say. */
    ...(kept.length === keys.length ? [] : kept),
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
    archiveMembership: refused,
    archivedMembership: () => undefined,
    archivedMembershipsOf: () => [],
    forgetArchivedMembership: refused,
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
  /* A group's championships (`cups:<group>`): each one's own rows, found by the core's list of them. */
  const cupGroups = new Set(keys.flatMap((key) => cupsGroupOf(key) ?? []))
  if (cupGroups.size > 0) {
    const cups = ((rows.get('competitions') ?? []) as Row<'competitions'>[]).flatMap(
      (competition) =>
        competition.groupId !== undefined && cupGroups.has(competition.groupId)
          ? [{ kind: 'cup' as const, id: competition.id }]
          : [],
    )
    const unique = [...new Map(cups.map((ref) => [ref.id, ref])).values()]
    if (unique.length > 0) for (const held of await source.rows(unique)) merge(rows, held)
  }
  /* A history's projections count its finished days, whose rows stay in each day. */
  if (days) {
    for (const ref of refs) {
      if (ref.kind === 'history') merge(rows, await source.historyDays(ref.id))
    }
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
  const extra = await source.byKeys(
    new Map<ResourceName, readonly string[]>([
      ['people', [...persons].sort()],
      ['players', own],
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
  name: string,
  input: unknown,
  ifNoneMatch: string | null,
  now: Date,
  whole?: Db,
): Promise<TaggedQueryResponse> {
  const keys =
    queryReads(name, input, { person: reader.person, groups: [...reader.standing.keys()] }) ?? []
  const tag = keys.length === 0 ? undefined : await tagOf(source, reader, name, input, keys)
  if (tag !== undefined && holds(ifNoneMatch, tag.etag)) return { status: 304, etag: tag.etag }
  /* Refused: only what the reader may open is read, so the query refuses as it does today. */
  const opened = tag === undefined ? [] : tag.keys
  const db = whole ?? sliceDb(await sliceOf(source, reader, opened, countsDays(name)))
  const answered = answerQuery(db, now, name, input, reader.person)
  return answered.status === 200 && tag !== undefined ? { ...answered, etag: tag.etag } : answered
}
