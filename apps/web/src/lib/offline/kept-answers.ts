import { keptFormat } from '@repo/domain'
import { z } from 'zod'
import {
  confirmKept,
  onNamedAnswer,
  onSubjectLost,
  seedHistoryPage,
  seedHistorySlice,
  seedNamedAnswer,
  type Answered,
  type AnswerTag,
} from '@/lib/data'
import { onOwnStanding, ownStanding, ownVersion, type OwnStanding } from '@/lib/data/own-standing'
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
 * an answer read under another access goes with it; and one whose reader may
 * no longer have it goes when the server says so (`review`): the device
 * never decides that by itself, since a player hired from outside rightly
 * keeps answers read from a group whose rows he is not sent.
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
/** The device's rows are read and put back: a review before that would find none. */
let ready = false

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

function drop(keys: readonly string[]): void {
  for (const key of keys) {
    mine.delete(key)
    doubted.delete(key)
    confirmed.delete(key)
  }
  void remove(keys).catch(reportCaught)
}

/* ------------------------- Whose answers they still are ------------------------- */

/*
 * An answer is kept for as long as the server would still give it to this
 * reader. Removed from a group, a person must not go on reading its caixa
 * from their phone; and their phone may have let the group's rows go long
 * before, so no loss is ever heard for them (the owner, 2026-12-13). So, once
 * the account's own subject is on the device and there is a connection, the
 * server is asked again for:
 *
 * - every answer about a group where the account's role is not what it was
 *   when last reviewed (left, removed, promoted, demoted, or never a member);
 * - every answer about a day or a championship that names no group;
 * - every answer read from a subject the store has just lost.
 *
 * A refusal removes it, here and from the screen; an answer keeps it (and
 * brings it up to date); no connection leaves it for the next review. What a
 * member reads from their own groups is not asked: their role there is
 * unchanged, and a changed role is exactly what is asked. The account's own
 * answers (their calls, their groups, their career) name no one else's.
 */

/** The groups an answer is about: those it read from, and the one its question names. */
function groupsOf(row: Kept): string[] {
  const groups = new Set<string>()
  if (row.tag !== undefined && row.tag.reads !== 'everything') {
    for (const subject of row.tag.reads) {
      const at = subject.indexOf(':')
      const kind = subject.slice(0, at)
      if (kind === 'core' || kind === 'history' || kind === 'cups')
        groups.add(subject.slice(at + 1))
    }
  }
  for (const part of row.queryKey) {
    if (isRecord(part) && typeof part.groupId === 'string') groups.add(part.groupId)
  }
  /* A history list names its group fourth, bare. */
  const [kind, , , fourth] = row.queryKey
  if (kind === 'history' && typeof fourth === 'string') groups.add(fourth)
  return [...groups]
}

/** Whether an answer is about nobody but the account: read from its own subject, or asked with nothing. */
function ownOnly(row: Kept): boolean {
  if (row.tag !== undefined && row.tag.reads !== 'everything') {
    return row.tag.reads.every((subject) => subject.startsWith('me:'))
  }
  return row.queryKey.every((part) => !isRecord(part) || Object.keys(part).length === 0)
}

const standingPrefix = 'kept-answers:standing:'
const standingSchema = z.object({ version: z.number(), roles: z.record(z.string(), z.string()) })

/** The standing the kept answers were last reviewed under; none on a device never reviewed. */
function reviewedUnder(account: string): OwnStanding | undefined {
  try {
    const stored = window.localStorage.getItem(standingPrefix + account)
    const parsed = standingSchema.safeParse(stored === null ? undefined : JSON.parse(stored))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

function reviewed(account: string, standing: OwnStanding): void {
  try {
    window.localStorage.setItem(standingPrefix + account, JSON.stringify(standing))
  } catch {
    /* Reviewed again next time: more asked, nothing wrong. */
  }
}

const formatKey = 'kept-answers:format'

/**
 * Whether the answers on the device were kept under this build's kept format
 * (`keptFormat`, which also names the device store's file). Under another,
 * what an answer may carry has changed: none is put back, as no row is. A
 * device that cannot say (no storage) keeps none across a start anyway.
 */
function sameFormat(): boolean {
  try {
    if (window.localStorage.getItem(formatKey) === keptFormat) return true
    window.localStorage.setItem(formatKey, keptFormat)
  } catch {
    /* Nothing says under which format they were kept. */
  }
  return false
}

/** Another account's standing goes when its answers do: at the start of this one. */
function forgetOthersStanding(account: string): void {
  try {
    const others = Object.keys(window.localStorage).filter(
      (key) => key.startsWith(standingPrefix) && key !== standingPrefix + account,
    )
    for (const key of others) window.localStorage.removeItem(key)
  } catch {
    /* Nothing was kept. */
  }
}

/** Read from a subject just lost: asked whatever the standing says. */
const doubted = new Set<string>()
/** Asked and answered since this page loaded, under the standing below. */
const confirmed = new Set<string>()
let confirmedUnder: number | undefined
/**
 * The version of the account's own subject the last review was tried under:
 * the store's changes start another only when it moved. One the server could
 * not be reached for is tried again when the layout next loads or the
 * connection returns, and not before a pause, so a server that is down is not
 * asked on every change.
 */
let triedAt: number | undefined
let waitUntil = 0
const pauseAfterUnreachableMs = 30_000
let reviewing = false
let reviewAgain = false
const askedAtOnce = 4

function review(): void {
  if (reviewing) {
    reviewAgain = true
    return
  }
  const account = started
  if (account === undefined || !ready || !window.navigator.onLine) return
  if (currentPlayerId() !== account) return
  const standing = ownStanding(currentPlayerId())
  if (standing === undefined) return
  if (Date.now() < waitUntil && doubted.size === 0) return
  triedAt = standing.version
  if (confirmedUnder !== standing.version) {
    /* The account's own subject moved: a hire may have ended with it, so those are asked again. */
    confirmed.clear()
    confirmedUnder = standing.version
  }
  const before = reviewedUnder(account)
  const due = [...mine.values()].filter((row) => {
    if (confirmed.has(row.key)) return false
    if (doubted.has(row.key)) return true
    const groups = groupsOf(row)
    if (groups.length === 0) return !ownOnly(row)
    return groups.some(
      (group) =>
        standing.roles[group] === undefined || standing.roles[group] !== before?.roles[group],
    )
  })
  if (due.length === 0) {
    if (before?.version !== standing.version) reviewed(account, standing)
    return
  }
  reviewing = true
  void ask(account, due)
    .then((all) => {
      /* Only a review that reached the server for every answer settles this standing. */
      if (started !== account) return
      if (all) reviewed(account, standing)
      else waitUntil = Date.now() + pauseAfterUnreachableMs
    })
    .catch(reportCaught)
    .finally(() => {
      reviewing = false
      if (!reviewAgain) return
      reviewAgain = false
      review()
    })
}

/** Ask the server for each again, a few at a time; whether every one was answered or refused. */
async function ask(account: string, rows: readonly Kept[]): Promise<boolean> {
  let all = true
  const waiting = [...rows]
  async function next(): Promise<void> {
    for (let row = waiting.shift(); row !== undefined; row = waiting.shift()) {
      const said = await confirmKept(row.queryKey)
      if (started !== account) return
      if (said === 'unreachable') all = false
      else if (said === 'refused') drop([row.key])
      else {
        confirmed.add(row.key)
        doubted.delete(row.key)
      }
    }
  }
  await Promise.all(Array.from({ length: askedAtOnce }, next))
  return all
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
  onSubjectLost((subject, why) => {
    const read = [...mine.values()].filter((row) => readFrom(row, subject)).map((row) => row.key)
    if (why === 'access') {
      /* Read under an access the reader no longer has: computed for someone they are not now. */
      drop(read)
      return
    }
    /* Not theirs to open, which is not yet 'not theirs to be answered': the server says which. */
    for (const key of read) doubted.add(key)
    review()
  })
  /* The store tells of every change (each goal of a live game): only the account's own subject moving matters. */
  onOwnStanding(() => {
    if (started !== undefined && ownVersion(currentPlayerId()) !== triedAt) review()
  })
  window.addEventListener('online', () => {
    waitUntil = 0
    review()
  })
  /* On the way to signing out: the store's own listener holds the page until its part is gone. */
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement)) return
      if (new URL(link.href).pathname !== signOutPath) return
      try {
        if (started !== undefined) window.localStorage.removeItem(standingPrefix + started)
      } catch {
        /* Nothing was kept. */
      }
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
    ready = false
    mine.clear()
    doubted.clear()
    confirmed.clear()
    triedAt = undefined
    waitUntil = 0
    forgetOthersStanding(account)
    listen()
    try {
      if (!sameFormat()) await clear()
      for (const row of await read(account)) if (started === account) mine.set(row.key, row)
    } catch (error) {
      reportCaught(error)
    }
    ready = started === account
  }
  putBack()
  review()
}
