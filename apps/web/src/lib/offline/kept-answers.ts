import { z } from 'zod'
import {
  onNamedAnswer,
  onSubjectLost,
  seedHistoryPage,
  seedNamedAnswer,
  type Answered,
  type AnswerTag,
} from '@/lib/data'
import { reportCaught } from '@/lib/telemetry'

/*
 * The last answer of each named query and the first page of each history
 * list, kept on the device per account (docs/design/data-loading.md, section
 * 8; docs/design/offline-day.md, section 5): a screen shows them at once on
 * a return visit and, with no connection, instead of failing. Rows live in
 * the subject store; these are answers the server computed, which the device
 * cannot compute again, so their last copy is what there is to show.
 *
 * In an IndexedDB database of its own, as the outbox has: one writer per
 * file. The named-query client hands answers over and takes them back
 * (`onNamedAnswer`, `seedNamedAnswer`, `seedHistoryPage`); a copy put back is
 * stale from the start, so it is asked again as soon as the server answers,
 * by its `ETag` where it has one.
 *
 * Whose they are: an answer is kept under the account that asked. At start
 * every other account's are removed, as they are on the way to signing out;
 * an answer read from a subject this reader lost (a membership gone, another
 * access) goes with it.
 */

const databaseName = 'kept-answers'
const storeName = 'answers'

/** No copy older than this is put back: by then it says little of the present. */
const keptForMs = 30 * 24 * 60 * 60 * 1000
/** The most answers kept for an account; the oldest go first. */
const keptAtMost = 200
/** An answer larger than this (as text) is not kept: a history's later pages and the like are read online. */
const largestKept = 400_000

const tagSchema = z.object({
  etag: z.string().optional(),
  reads: z.union([z.array(z.string()), z.literal('everything')]),
})

const keptSchema = z.object({
  /** The query's key as text: one copy per query and input. */
  key: z.string(),
  account: z.string(),
  kind: z.enum(['named', 'history']),
  queryKey: z.array(z.unknown()),
  /** A named query's answer, or a history list's first page. */
  answer: z.record(z.string(), z.unknown()),
  tag: tagSchema.optional(),
  keptAt: z.number(),
})

type Kept = z.infer<typeof keptSchema>

let opening: Promise<IDBDatabase> | undefined

function requested<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'))
    }
  })
}

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'key' })
    }
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB did not open'))
    }
  }).catch((error: unknown) => {
    /* Tried again on the next use: a private window may refuse once. */
    opening = undefined
    throw error
  })
  return opening
}

async function all(): Promise<Kept[]> {
  const db = await database()
  const rows: unknown[] = await requested(db.transaction(storeName).objectStore(storeName).getAll())
  const kept: Kept[] = []
  for (const row of rows) {
    const parsed = keptSchema.safeParse(row)
    if (parsed.success) kept.push(parsed.data)
  }
  return kept
}

async function remove(keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return
  const db = await database()
  const store = db.transaction(storeName, 'readwrite').objectStore(storeName)
  await Promise.all(keys.map((key) => requested(store.delete(key))))
}

async function clear(): Promise<void> {
  const db = await database()
  await requested(db.transaction(storeName, 'readwrite').objectStore(storeName).clear())
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The row for an answer as it landed, or nothing when it is not one to keep. */
function rowOf(account: string, answered: Answered, at: number): Kept | undefined {
  const answer: unknown = answered.kind === 'named' ? answered.data : answered.page
  if (!isRecord(answer)) return undefined
  /* A named query's key names its viewer: another's answer is never kept as this account's. */
  if (answered.kind === 'named' && answered.queryKey[2] !== account) return undefined
  let key: string
  try {
    key = JSON.stringify(answered.queryKey)
    if (JSON.stringify(answer).length > largestKept) return undefined
  } catch {
    return undefined
  }
  const reads = answered.tag?.reads
  const tag =
    answered.tag === undefined || reads === undefined
      ? undefined
      : { etag: answered.tag.etag, reads: reads === 'everything' ? reads : [...reads] }
  return {
    key,
    account,
    kind: answered.kind,
    queryKey: [...answered.queryKey],
    answer,
    tag,
    keptAt: at,
  }
}

async function keep(row: Kept): Promise<void> {
  const db = await database()
  await requested(db.transaction(storeName, 'readwrite').objectStore(storeName).put(row))
}

/** A kept tag as the client takes it back. */
function tagOf(row: Kept): AnswerTag | undefined {
  return row.tag === undefined ? undefined : { etag: row.tag.etag, reads: row.tag.reads }
}

/** Whether an answer was read from a subject: one read from everything, or untagged, counts. */
function readFrom(row: Kept, subject: string): boolean {
  if (row.tag === undefined || row.tag.reads === 'everything') return true
  return row.tag.reads.includes(subject)
}

const signOutPath = '/sair'

let started: string | undefined
let listening = false

/**
 * Put the account's kept answers back and keep each new one from here on.
 * Resolves once they are back, so a screen that asks next finds them; a
 * device that cannot keep (no IndexedDB, a private window) resolves the same,
 * with nothing put back.
 */
export async function startKeptAnswers(account: string): Promise<void> {
  if (started === account || typeof indexedDB === 'undefined') return
  started = account
  try {
    const now = Date.now()
    const rows = await all()
    const mine = rows
      .filter((row) => row.account === account && now - row.keptAt < keptForMs)
      .sort((a, b) => b.keptAt - a.keptAt)
    const kept = new Set(mine.slice(0, keptAtMost).map((row) => row.key))
    for (const row of mine) {
      if (!kept.has(row.key)) continue
      if (row.kind === 'named') seedNamedAnswer(row.queryKey, row.answer, tagOf(row))
      else seedHistoryPage(row.queryKey, row.answer, tagOf(row))
    }
    /* Another account's, the old and the ones past the most kept: not awaited, nothing reads them. */
    void remove(rows.filter((row) => !kept.has(row.key)).map((row) => row.key)).catch(reportCaught)
  } catch (error) {
    reportCaught(error)
  }
  if (listening) return
  listening = true
  onNamedAnswer((answered) => {
    if (started === undefined) return
    const row = rowOf(started, answered, Date.now())
    if (row !== undefined) void keep(row).catch(reportCaught)
  })
  onSubjectLost((subject) => {
    void all()
      .then((rows) => remove(rows.filter((row) => readFrom(row, subject)).map((row) => row.key)))
      .catch(reportCaught)
  })
  /* On the way to signing out: the store's own listener holds the page until its part is gone. */
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement)) return
      if (new URL(link.href).pathname !== signOutPath) return
      started = undefined
      void clear().catch(reportCaught)
    },
    { capture: true },
  )
}
