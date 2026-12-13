import { z } from 'zod'
import {
  onNamedAnswer,
  onSubjectLost,
  seedHistoryPage,
  seedHistorySlice,
  seedNamedAnswer,
  type Answered,
  type AnswerTag,
} from '@/lib/data'
import { currentPlayerId } from '@/lib/data/persona'
import { reportCaught } from '@/lib/telemetry'

/*
 * The last answer of each named query, the first page of each history list
 * and each narrowed history read whole, kept on the device per account
 * (docs/design/data-loading.md, section 8; docs/design/offline-day.md,
 * section 5): a screen shows them at once on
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
  kind: z.enum(['named', 'history', 'slice']),
  queryKey: z.array(z.unknown()),
  /** A named query's answer, or a history list's first page; empty for a slice. */
  answer: z.record(z.string(), z.unknown()),
  /** A narrowed history read whole: its rows. */
  rows: z.array(z.unknown()).optional(),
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
  const answer: unknown =
    answered.kind === 'named' ? answered.data : answered.kind === 'history' ? answered.page : {}
  if (!isRecord(answer)) return undefined
  const rows = answered.kind === 'slice' ? [...answered.rows] : undefined
  let key: string
  try {
    key = JSON.stringify(answered.queryKey)
    if (JSON.stringify(rows ?? answer).length > largestKept) return undefined
  } catch {
    return undefined
  }
  const given = answered.kind === 'slice' ? undefined : answered.tag
  const reads = given?.reads
  const tag =
    given === undefined || reads === undefined
      ? undefined
      : { etag: given.etag, reads: reads === 'everything' ? reads : [...reads] }
  return {
    key,
    account,
    kind: answered.kind,
    queryKey: [...answered.queryKey],
    answer,
    rows,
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

/** The account whose answers are here, and its rows by key: what is put back. */
let started: string | undefined
const mine = new Map<string, Kept>()
let listening = false

/*
 * The client drops an answer no screen has watched for some minutes, a copy
 * put back included, and nothing tells of it: so every copy is offered again
 * each time the layout loads, which a navigation does. One already there is
 * left alone, so this costs a lookup per answer.
 */
function putBack(): void {
  for (const row of mine.values()) {
    if (row.kind === 'named') seedNamedAnswer(row.queryKey, row.answer, tagOf(row))
    else if (row.kind === 'slice') seedHistorySlice(row.queryKey, row.rows ?? [])
    else seedHistoryPage(row.queryKey, row.answer, tagOf(row))
  }
}

/** The account's rows, newest first, no more than are kept; the rest are removed from the device. */
async function read(account: string): Promise<Kept[]> {
  const now = Date.now()
  const rows = await all()
  const kept = rows
    .filter((row) => row.account === account && now - row.keptAt < keptForMs)
    .sort((a, b) => b.keptAt - a.keptAt)
    .slice(0, keptAtMost)
  const keys = new Set(kept.map((row) => row.key))
  /* Another account's, the old and the ones past the most kept: not awaited, nothing reads them. */
  void remove(rows.filter((row) => !keys.has(row.key)).map((row) => row.key)).catch(reportCaught)
  return kept
}

function listen(): void {
  if (listening) return
  listening = true
  onNamedAnswer((answered) => {
    /*
     * Whose it is: the account signed in as it lands, never the viewer its
     * key names. Inside a group that is the person's Player there, which is
     * not their account's id for anyone with a Player of their own in that
     * group or hired into it (seen 2026-12-13: such answers were never kept).
     */
    if (started === undefined || currentPlayerId() !== started) return
    const row = rowOf(started, answered, Date.now())
    if (row === undefined) return
    mine.set(row.key, row)
    void keep(row).catch(reportCaught)
  })
  onSubjectLost((subject) => {
    const gone = [...mine.values()].filter((row) => readFrom(row, subject)).map((row) => row.key)
    for (const key of gone) mine.delete(key)
    void remove(gone).catch(reportCaught)
  })
  /* On the way to signing out: the store's own listener holds the page until its part is gone. */
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement)) return
      if (new URL(link.href).pathname !== signOutPath) return
      started = undefined
      mine.clear()
      void clear().catch(reportCaught)
    },
    { capture: true },
  )
}

/**
 * Put the account's kept answers back and keep each new one from here on.
 * Called each time the layout loads: the first call reads the device, the
 * next ones offer again what the client dropped. Resolves once they are back,
 * so a screen that asks next finds them; a device that cannot keep (no
 * IndexedDB, a private window) resolves the same, with nothing put back.
 */
export async function startKeptAnswers(account: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  if (started !== account) {
    started = account
    mine.clear()
    listen()
    try {
      for (const row of await read(account)) if (started === account) mine.set(row.key, row)
    } catch (error) {
      reportCaught(error)
    }
  }
  putBack()
}
