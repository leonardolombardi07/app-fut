import { ApiRequestError } from '@repo/api-client'
import { type DirectUpload, type UploadDeclaration } from '@repo/domain'
import { useSyncExternalStore } from 'react'
import { api, ensureBackend } from './backend'
import { newCommandId } from './clock'
import { reportFailure } from './errors'
import { type Delivered } from './send'
import {
  abortReason,
  admit,
  closedUntil,
  onPaceChange,
  sleepUntil,
  type PaceKind,
} from './upload-pace'
import { publishUploadSummary } from './upload-summary'

/*
 * Every upload of the app goes through this one queue (docs/backend.md,
 * "Files" and "Rate limits"): a few files at a time, a video on its own, at
 * the pace the API allows (`upload-pace.ts`). A request over the limit waits
 * for its window to end instead of failing; one that got no answer, or a
 * server's failure, is tried again after a growing pause. A file fails only
 * when the API refuses it for good, or after several tries; it then waits for
 * a person to try it again or take it out.
 *
 * Every step is safe to repeat: a file's id is made once, when it is queued,
 * and the ticket, the bytes (412 when already there), the confirmation, the
 * `PUT` and the command that follows are all idempotent on their ids, so a
 * try after an unknown outcome writes no second row.
 *
 * What lives where: the queue is this module's, not a screen's, so closing
 * the sheet that filled it leaves it running, and the shell shows it on every
 * screen (`upload-summary.ts`). A hidden tab keeps sending (its timers run
 * late, so waits are deadlines on the clock, checked again when the tab
 * shows). The bytes are in memory only: a reload or a closed tab loses what
 * was not sent, so leaving the page asks first while anything is pending.
 * Keeping the bytes on the device across a reload belongs to the device
 * storage of docs/design/data-loading.md (stages D2 and E), and the command
 * that follows a batch is confirmed first, which never waits for a restart.
 */

export type FailureCode = ApiRequestError['code'] | 'unknown'

export type UploadState =
  | { kind: 'waiting' }
  /** `sent` is the share of the bytes gone, where the upload can tell. */
  | { kind: 'sending'; sent: number | undefined }
  | { kind: 'confirming' }
  /** The files are in; the command that puts them to use is on its way. */
  | { kind: 'saving' }
  | { kind: 'done' }
  | { kind: 'failed'; code: FailureCode }

/** A file of the queue, as a screen shows it. */
export type UploadItem = {
  id: string
  batchId: string
  name: string
  /** A picture of it (a video's poster), as an object URL the queue lets go with the item. */
  preview: string | undefined
  video: boolean
  state: UploadState
}

/** The bytes of one file the API keeps, and what it is. */
export type UploadPart = { declared: UploadDeclaration; bytes: Blob }

/** Sent once every part is stored, under one command id on every try. */
export type Finish = (commandId: string) => Promise<Delivered>

/** One entry of a batch: its files (a video and its poster), and what then puts them to use. */
export type QueuedFile = {
  /** The item's id: the caller's, so it knows which entries are done. */
  id: string
  name: string
  preview?: string
  video: boolean
  parts: UploadPart[]
  finish: Finish
}

type Part = UploadPart & {
  /** No ticket asked yet; `null`, through the API's `PUT`; else where the bytes go, and since when. */
  direct: { upload: DirectUpload; at: number } | null | undefined
  stored: boolean
}

type Job = {
  item: UploadItem
  parts: Part[]
  /** A video: sent on its own, a phone sending several at once fails them all. */
  heavy: boolean
  /** One file a form waits for: ahead of any batch, and not listed. */
  urgent: boolean
  finish: Finish | undefined
  commandId: string
  controller: AbortController
  running: boolean
  /** Hears the end of an urgent upload. */
  settled: ((stored: boolean) => void) | undefined
}

/** Requests out at once; a video takes two of them. */
const slots = 3
/** Tries of a step that got no answer or a server's failure, and the pause before the first one again. */
const tries = 6
const firstPauseMs = 1000
const longestPauseMs = 30_000
/** Windows waited out for one step before it counts as failed: twenty minutes at a minute a window. */
const limitedAtMost = 20
/** A signed upload lasts fifteen minutes (`files.ts`); one older than this asks for a new one first. */
const ticketKeptMs = 10 * 60 * 1000
/** A batch whose files fail together says so once in this long. */
const reportEveryMs = 10_000

const jobs: Job[] = []
/** The items of each batch that were stored and put to use, and of each batch that ended, all of them. */
const doneIn = new Map<string, string[]>()
const finishedBatches = new Map<string, readonly string[]>()
const reportedAt = new Map<string, number>()
let listed: readonly UploadItem[] = []
const listeners = new Set<() => void>()

function pending(job: Job): boolean {
  const { kind } = job.item.state
  return kind !== 'done' && kind !== 'failed'
}

function emit(): void {
  listed = jobs.filter((job) => !job.urgent).map((job) => job.item)
  for (const listener of listeners) listener()
  summarize()
  guardLeaving(jobs.some(pending))
}

let summaryTimer: ReturnType<typeof setTimeout> | undefined

function summarize(): void {
  clearTimeout(summaryTimer)
  const items = jobs.filter((job) => !job.urgent).map((job) => job.item)
  if (items.length === 0) {
    publishUploadSummary(undefined)
    return
  }
  const done = items.filter((item) => item.state.kind === 'done').length
  const failed = items.filter((item) => item.state.kind === 'failed').length
  const left = items.length - done - failed
  const now = Date.now()
  const until = Math.max(closedUntil('uploads', now) ?? 0, closedUntil('commands', now) ?? 0)
  const resumesAt = left > 0 && until > now ? until : undefined
  publishUploadSummary({ total: items.length, done, failed, pending: left, resumesAt })
  /* Said again once the queue starts again. */
  if (resumesAt !== undefined) summaryTimer = setTimeout(summarize, resumesAt - now + 50)
}

onPaceChange(summarize)

function leaving(event: BeforeUnloadEvent): void {
  event.preventDefault()
}

let guarding = false

/** Leaving the page loses what was not sent, so the browser asks first. */
function guardLeaving(on: boolean): void {
  if (on === guarding || typeof window === 'undefined') return
  guarding = on
  if (on) window.addEventListener('beforeunload', leaving)
  else window.removeEventListener('beforeunload', leaving)
}

function setState(job: Job, state: UploadState): void {
  /* Progress moves by whole percents on screen: anything finer is not drawn. */
  const before = job.item.state
  if (
    before.kind === 'sending' &&
    state.kind === 'sending' &&
    before.sent !== undefined &&
    state.sent !== undefined &&
    Math.floor(before.sent * 100) === Math.floor(state.sent * 100)
  ) {
    return
  }
  job.item = { ...job.item, state }
  if (!jobs.includes(job)) return
  emit()
}

function remove(job: Job): void {
  const at = jobs.indexOf(job)
  if (at === -1) return
  jobs.splice(at, 1)
  if (job.item.preview !== undefined) URL.revokeObjectURL(job.item.preview)
  const { batchId } = job.item
  if (!job.urgent && !jobs.some((other) => other.item.batchId === batchId)) {
    finishedBatches.set(batchId, doneIn.get(batchId) ?? [])
    doneIn.delete(batchId)
    reportedAt.delete(batchId)
  }
}

/** Clears a batch once none of its files waits or failed: the shell stops showing it. */
function clearFinished(batchId: string): void {
  const own = jobs.filter((job) => job.item.batchId === batchId)
  if (own.length === 0 || own.some((job) => job.item.state.kind !== 'done')) return
  for (const job of own) remove(job)
}

/* Scheduling. */

function weight(job: Job): number {
  return job.heavy ? 2 : 1
}

function pump(): void {
  let used = jobs.filter((job) => job.running).reduce((sum, job) => sum + weight(job), 0)
  const ready = jobs
    .filter((job) => !job.running && job.item.state.kind === 'waiting')
    .sort((a, b) => Number(b.urgent) - Number(a.urgent))
  for (const job of ready) {
    if (used + weight(job) > slots) {
      /* An urgent file waits for room rather than let a later batch file pass it. */
      if (job.urgent) break
      continue
    }
    used += weight(job)
    void run(job)
  }
}

async function run(job: Job): Promise<void> {
  job.running = true
  const { signal } = job.controller
  try {
    await ensureBackend()
    for (const part of job.parts) {
      if (part.stored) continue
      await store(job, part, signal)
      part.stored = true
    }
    if (job.finish) {
      setState(job, { kind: 'saving' })
      await finish(job, job.finish, signal)
    }
    setState(job, { kind: 'done' })
    if (!job.urgent)
      doneIn.set(job.item.batchId, [...(doneIn.get(job.item.batchId) ?? []), job.item.id])
    job.settled?.(true)
    if (job.urgent) remove(job)
    else clearFinished(job.item.batchId)
  } catch (error) {
    /* Taken out by a person: already off the list. */
    if (signal.aborted) return
    console.error('Upload failed', error)
    setState(job, { kind: 'failed', code: codeOf(error) })
    report(job, error)
    job.settled?.(false)
    if (job.urgent) remove(job)
  } finally {
    job.running = false
    emit()
    pump()
  }
}

function codeOf(error: unknown): FailureCode {
  return error instanceof ApiRequestError ? error.code : 'unknown'
}

/** A toast for the failure; a batch failing all at once (no connection) says so once. */
function report(job: Job, error: unknown): void {
  if (!job.urgent) {
    const { batchId } = job.item
    const now = Date.now()
    const last = reportedAt.get(batchId)
    if (last !== undefined && now - last < reportEveryMs) return
    reportedAt.set(batchId, now)
  }
  reportFailure(error)
}

/** One file's bytes into the store, and its row. */
async function store(job: Job, part: Part, signal: AbortSignal): Promise<void> {
  let renewed = false
  for (;;) {
    if (part.direct === undefined || (part.direct && Date.now() - part.direct.at > ticketKeptMs)) {
      const ticket = await step(
        'uploads',
        signal,
        () => api.uploadTicket(part.declared, signal),
        /* With no file store the ticket is free; the `PUT` is what counts. */
        (direct) => direct !== null,
      )
      part.direct = ticket === null ? null : { upload: ticket, at: Date.now() }
    }
    if (part.direct === null) {
      setState(job, { kind: 'sending', sent: undefined })
      await step('uploads', signal, () => api.putUpload(part.declared, part.bytes, signal))
      return
    }
    const { upload } = part.direct
    setState(job, { kind: 'sending', sent: 0 })
    try {
      await step(undefined, signal, () =>
        api.sendUpload(upload, part.bytes, {
          progress: (sent) => {
            setState(job, { kind: 'sending', sent })
          },
          signal,
        }),
      )
    } catch (error) {
      /* The store refused what was signed (it expired meanwhile): once more, on a new ticket. */
      if (!signal.aborted && !renewed && refusedByStore(error)) {
        renewed = true
        part.direct = undefined
        continue
      }
      throw error
    }
    setState(job, { kind: 'confirming' })
    await step('commands', signal, () => api.confirmUpload(part.declared, signal))
    return
  }
}

function refusedByStore(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.code === 'network' &&
    error.status !== undefined &&
    error.status >= 400 &&
    error.status < 500
  )
}

/** No answer, or a server's own failure: it may or may not have been applied, and is safe to try again. */
function unanswered(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status !== 429 &&
    (error.status === undefined ? error.code === 'network' : error.status >= 500)
  )
}

function limited(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.code === 'limited'
}

/**
 * One request of an upload, admitted by the pace of `kind` (none for the
 * bytes to the file store, which the API does not count), waiting out the
 * limit and trying again after no answer. `counts` says whether the API
 * counted an answer.
 */
async function step<Result>(
  kind: PaceKind | undefined,
  signal: AbortSignal,
  attempt: () => Promise<Result>,
  counts: (result: Result) => boolean = () => true,
): Promise<Result> {
  let failures = 0
  let waits = 0
  for (;;) {
    const ticket = kind === undefined ? undefined : await admit(kind, signal)
    try {
      const result = await attempt()
      if (counts(result)) ticket?.counted()
      else ticket?.uncounted()
      return result
    } catch (error) {
      if (signal.aborted) {
        ticket?.counted()
        throw error
      }
      if (limited(error) && ticket !== undefined) {
        ticket.limited(error.retryAfter)
        waits += 1
        if (waits > limitedAtMost) throw error
        continue
      }
      ticket?.counted()
      failures += 1
      if (!unanswered(error) || failures >= tries) throw error
      await pause(failures, signal)
    }
  }
}

/** The command that puts the stored files to use, waiting out the limit as a step does. */
async function finish(job: Job, send: Finish, signal: AbortSignal): Promise<void> {
  let failures = 0
  let waits = 0
  for (;;) {
    const ticket = await admit('commands', signal)
    const delivered = await send(job.commandId)
    if (delivered.ok) {
      ticket.counted()
      return
    }
    const { error } = delivered
    if (limited(error)) {
      ticket.limited(error.retryAfter)
      waits += 1
      if (waits > limitedAtMost) throw error
      continue
    }
    ticket.counted()
    failures += 1
    if (!unanswered(error)) {
      /* Refused for good under this id: a person's try again is a new command. */
      job.commandId = newCommandId()
      throw error
    }
    if (failures >= tries) throw error
    await pause(failures, signal)
  }
}

/** Twice as long after each failure; with no connection at all, until it is back. */
async function pause(failures: number, signal: AbortSignal): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await online(signal)
    return
  }
  const wait = Math.min(longestPauseMs, firstPauseMs * 2 ** (failures - 1))
  /* Spread, so files that failed together do not all come back at once. */
  await sleepUntil(Date.now() + wait * (0.75 + Math.random() * 0.5), signal)
}

function online(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    function back() {
      signal.removeEventListener('abort', aborted)
      resolve()
    }
    function aborted() {
      window.removeEventListener('online', back)
      reject(abortReason(signal))
    }
    window.addEventListener('online', back, { once: true })
    signal.addEventListener('abort', aborted, { once: true })
  })
}

/* What screens and the data layer call. */

function newJob(input: {
  id: string
  batchId: string
  name: string
  preview: string | undefined
  video: boolean
  parts: UploadPart[]
  finish: Finish | undefined
  urgent: boolean
}): Job {
  return {
    item: {
      id: input.id,
      batchId: input.batchId,
      name: input.name,
      preview: input.preview,
      video: input.video,
      state: { kind: 'waiting' },
    },
    parts: input.parts.map((part) => ({ ...part, direct: undefined, stored: false })),
    heavy: input.video,
    urgent: input.urgent,
    finish: input.finish,
    commandId: newCommandId(),
    controller: new AbortController(),
    running: false,
    settled: undefined,
  }
}

/**
 * Queue a batch the person may leave behind: it goes on with the sheet
 * closed. Answers the batch's id, to follow it (`useUploadBatch`).
 */
export function queueBatch(files: readonly QueuedFile[]): string {
  const batchId = crypto.randomUUID()
  for (const file of files) {
    jobs.push(
      newJob({
        id: file.id,
        batchId,
        name: file.name,
        preview: file.preview,
        video: file.video,
        parts: file.parts,
        finish: file.finish,
        urgent: false,
      }),
    )
  }
  emit()
  pump()
  return batchId
}

/**
 * One file a form waits for (a photo, a receipt, a picture): ahead of any
 * batch, paced and tried again like the rest. Resolves to whether its row
 * is written; a failure is already reported.
 */
export function uploadNow(part: UploadPart): Promise<boolean> {
  const id = crypto.randomUUID()
  const job = newJob({
    id,
    batchId: id,
    name: '',
    preview: undefined,
    video: false,
    parts: [part],
    finish: undefined,
    urgent: true,
  })
  const settled = new Promise<boolean>((resolve) => {
    job.settled = resolve
  })
  jobs.push(job)
  emit()
  pump()
  return settled
}

function jobOf(id: string): Job | undefined {
  return jobs.find((job) => job.item.id === id && !job.urgent)
}

/** Whether a person may still take it out: not once the command that uses it is on its way. */
export function cancellable(item: UploadItem): boolean {
  return item.state.kind !== 'saving' && item.state.kind !== 'done'
}

function cancel(job: Job): void {
  if (!cancellable(job.item)) return
  job.controller.abort(new DOMException('Cancelled', 'AbortError'))
  job.settled?.(false)
  const { batchId } = job.item
  remove(job)
  clearFinished(batchId)
}

/** Takes one file out: what it sent so far is never put to use. */
export function cancelUpload(id: string): void {
  const job = jobOf(id)
  if (job) cancel(job)
  emit()
  pump()
}

/** Takes out every file of a batch that is not on its last step, or of every batch. */
export function cancelUploads(batchId?: string): void {
  for (const job of jobs.filter((one) => !one.urgent)) {
    if (batchId === undefined || job.item.batchId === batchId) cancel(job)
  }
  emit()
  pump()
}

/** Sends a failed file again, from the step it failed at, with the same ids. */
export function retryUpload(id: string): void {
  const job = jobOf(id)
  if (job?.item.state.kind !== 'failed') return
  job.item = { ...job.item, state: { kind: 'waiting' } }
  emit()
  pump()
}

/** Every failed file again, of one batch or of all. */
export function retryUploads(batchId?: string): void {
  for (const job of jobs) {
    if (job.urgent || job.item.state.kind !== 'failed') continue
    if (batchId !== undefined && job.item.batchId !== batchId) continue
    job.item = { ...job.item, state: { kind: 'waiting' } }
  }
  emit()
  pump()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Every batch's files, in the order they were queued. */
export function useUploads(): readonly UploadItem[] {
  return useSyncExternalStore(
    subscribe,
    () => listed,
    () => listed,
  )
}

/**
 * One batch: its files still listed, and once it ended (every file sent, or
 * taken out) the ids of those that were sent.
 */
export function useUploadBatch(batchId: string | undefined): {
  items: readonly UploadItem[]
  sent: readonly string[] | undefined
} {
  const all = useUploads()
  /* Read through the store, not in the body: the compiler would keep a module read by batchId alone. */
  function ended(): readonly string[] | undefined {
    return batchId === undefined ? undefined : finishedBatches.get(batchId)
  }
  const sent = useSyncExternalStore(subscribe, ended, ended)
  if (batchId === undefined) return { items: [], sent: undefined }
  return { items: all.filter((item) => item.batchId === batchId), sent }
}
