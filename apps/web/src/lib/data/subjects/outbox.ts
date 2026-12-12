import { ApiRequestError } from '@repo/api-client'
import {
  ApiError,
  type BatchOutcome,
  type CommandInput,
  type CommandName,
  type Wrote,
} from '@repo/domain'
import { createTransaction } from '@tanstack/react-db'
import { reportCaught } from '@/lib/telemetry'
import { api, ensureBackend } from '../backend'
import { newCommandId } from '../clock'
import { reportFailure } from '../errors'
import { currentPlayerId } from '../persona'
import { showNotSaved } from '../toast-store'
import { layerOf } from './collections'
import { isLeading, onLeading } from './leader'
import { forget, keep, waitingFor, waitingOne, type Mutation, type Waiting } from './outbox-storage'
import { applyWrote, askHeldAgain, isRereading, onStore } from './store'

/*
 * The outbox (docs/design/data-loading.md sections 6 and 17, D2 piece 5).
 *
 * - A tap is an optimistic transaction over the confirmed rows: its rows show
 *   at once, a read never erases them, and a refusal removes exactly them.
 * - It is kept in IndexedDB before anything is sent (`outbox-storage.ts`), per
 *   account and apart from the rows, so it survives a closed tab and a restart.
 *   Every tab shows every waiting command of the account as its own layer.
 * - Only the leader tab sends (H1): any tab stores, then nudges the leader on
 *   a `BroadcastChannel`; the leader sends everything waiting in one request
 *   (H3), in order, each under its own id, and tells every tab each outcome
 *   with what it wrote (H4), which each tab applies to the subjects it holds.
 * - A refusal undoes that command alone, reads the held subjects again and
 *   says in one toast how many actions were not saved.
 *
 * Our own rather than `@tanstack/offline-transactions`: that package sends one
 * command per call and keeps nothing in a tab that does not lead, so H1 and H3
 * were ours to write over it either way (section 16's proposal).
 */

/** The commands that may wait (architecture.md section 9): money and trust never do. */
export const optimisticCommands = [
  'recordGoal',
  'recordOwnGoal',
  'recordCard',
  'recordSubstitution',
  'recordMoment',
  'recordClock',
  'recordPeriod',
  'recordShootout',
  'recordKick',
  'amendKick',
  'voidEvent',
  'amendEvent',
  'markPresence',
  'changeTeams',
  'planNextMatch',
  'createTeamDraft',
  'changeTeamDraft',
  'renameTeamDraft',
  'removeTeamDraft',
  'restoreTeamDraft',
  'setAttributes',
  'setPlaystyles',
] as const satisfies readonly CommandName[]
export type OptimisticCommand = (typeof optimisticCommands)[number]

/** At most this many commands go in one request (`CommandBatch`). */
const batchAtMost = 100
/** Waits between tries while the API cannot be reached, doubling up to the last. */
const retryAfterMs = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000]

export { type Mutation } from './outbox-storage'

/* ------------------------------ Outcomes ---------------------------------- */

type Settled =
  | { kind: 'applied'; wrote: Wrote[] }
  | { kind: 'refused'; code: string; message: string; status: number }
  /* The account changed: kept for when it signs in again, gone from this screen. */
  | { kind: 'setAside' }

type Shown = {
  waiting: Waiting
  settle: (settled: Settled) => void
}

/** Every waiting command this tab shows, by command id, in the order they were made. */
const shown = new Map<string, Shown>()
let shownAccount: string | undefined

const listeners = new Set<() => void>()
let revision = 0

/** For the proof screen: what this tab shows as waiting. */
export function onOutbox(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function outboxRevision(): number {
  return revision
}

export function waitingShown(): readonly Waiting[] {
  return [...shown.values()].map((entry) => entry.waiting)
}

function changed(): void {
  revision += 1
  for (const listener of listeners) listener()
}

export type Sent = {
  at: number
  commands: number
  applied: number
  refused: number
  ms: number
  failed?: string
  /** Why commands were refused, once each. */
  reasons?: string[]
}

let sends: readonly Sent[] = []

/** For the proof screen: the leader's last requests. */
export function recentSends(): readonly Sent[] {
  return sends
}

function logSend(entry: Sent): void {
  sends = [entry, ...sends].slice(0, 30)
  changed()
}

/** Put a waiting command's rows over the confirmed ones, until its outcome. */
function show(waiting: Waiting): void {
  if (shown.has(waiting.commandId)) return
  let settle: (settled: Settled) => void = () => undefined
  const outcome = new Promise<Settled>((resolve) => {
    settle = resolve
  })
  shown.set(waiting.commandId, {
    waiting,
    settle: (settled) => {
      settle(settled)
    },
  })
  const settledHere = outcome.then((settled) => {
    shown.delete(waiting.commandId)
    changed()
    return settled
  })
  changed()
  if (waiting.rows.length === 0) return
  const transaction = createTransaction({
    autoCommit: false,
    /* Resolves when the leader has its outcome: the layer stays until then. */
    mutationFn: async () => {
      const settled = await settledHere
      if (settled.kind !== 'applied') throw new ApiRequestError('conflict', 'Not saved')
    },
  })
  try {
    transaction.mutate(() => {
      for (const row of waiting.rows) writeOver(row)
    })
  } catch (error) {
    /* A row this build cannot show: the command still waits and is sent. */
    reportCaught(error)
    return
  }
  if (transaction.mutations.length === 0) return
  /* Its failure is the refusal, already counted by the leader; nothing to report here. */
  transaction.commit().catch(() => undefined)
}

function writeOver(row: Mutation): void {
  const layer = layerOf(row.resource)
  if (layer === undefined) return
  if ('put' in row) {
    if (!layer.put(row.put)) reportCaught(new Error(`An optimistic ${row.resource} row failed its schema`))
  } else layer.remove(row.remove)
}

/** Every tab applies what the account's commands wrote, whoever made them. */
function settle(commandId: string, settled: Settled): void {
  if (settled.kind === 'applied') {
    if (settled.wrote.length > 0) applyWrote(settled.wrote)
    else askHeldAgain()
  } else if (settled.kind === 'refused') askHeldAgain()
  shown.get(commandId)?.settle(settled)
}

/* ------------------------------ Between tabs ------------------------------ */

type Told =
  | { kind: 'added'; account: string; commandId: string }
  | { kind: 'settled'; account: string; commandId: string; settled: Settled }

let channel: BroadcastChannel | undefined

function tell(told: Told): void {
  channel?.postMessage(told)
}

function heard(told: Told): void {
  if (told.account !== shownAccount) return
  if (told.kind === 'settled') {
    settle(told.commandId, told.settled)
    return
  }
  void waitingOne(told.commandId).then((waiting) => {
    if (waiting !== undefined && waiting.account === shownAccount) show(waiting)
    if (isLeading()) void drain()
  })
}

/* --------------------------------- Start ---------------------------------- */

let started = false

/** Show what the account has waiting, and send it if this tab leads. */
export function startOutbox(): void {
  if (started) return
  started = true
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('outbox')
    channel.onmessage = (event: MessageEvent<Told>) => {
      heard(event.data)
    }
  }
  onLeading(() => {
    void drain()
  })
  /* The epoch read again, or the store moved: the leader may send again. */
  onStore(() => {
    if (pausedForEpoch && !isRereading()) void drain()
  })
  window.addEventListener('online', () => {
    void drain()
  })
  void restore()
}

/**
 * Show the signed-in account's waiting commands. Another account's are set
 * aside (not shown, not sent) and kept: they are sent when it signs in again.
 */
export async function restore(): Promise<void> {
  const account = currentPlayerId()
  if (account !== shownAccount) {
    for (const entry of shown.values()) entry.settle({ kind: 'setAside' })
    shown.clear()
    shownAccount = account
  }
  try {
    for (const waiting of await waitingFor(account)) show(waiting)
  } catch (error) {
    reportCaught(error)
  }
  changed()
  void drain()
}

/* -------------------------------- Making ---------------------------------- */

/**
 * Make an optimistic command: its rows show at once, it is kept, then sent by
 * the leader. `saved` resolves to whether the API applied it; a refusal has
 * already been undone and counted in the toast.
 */
export function enqueue<Name extends OptimisticCommand>(
  name: Name,
  input: CommandInput<Name>,
  rows: readonly Mutation[],
): { saved: Promise<boolean> } {
  startOutbox()
  const account = currentPlayerId()
  if (account !== shownAccount) void restore()
  const waiting: Waiting = {
    commandId: newCommandId(),
    account,
    name,
    input,
    rows: [...rows],
    madeAt: Date.now(),
  }
  show(waiting)
  const saved = new Promise<boolean>((resolve) => {
    const entry = shown.get(waiting.commandId)
    if (entry === undefined) {
      resolve(false)
      return
    }
    const settleShown = entry.settle
    entry.settle = (settled) => {
      settleShown(settled)
      resolve(settled.kind === 'applied')
    }
  })
  keep(waiting).then(
    () => {
      tell({ kind: 'added', account, commandId: waiting.commandId })
      if (isLeading()) void drain()
    },
    (error: unknown) => {
      /* Not kept, so never sent: undone at once, as a refusal would be. */
      reportFailure(error)
      shown.get(waiting.commandId)?.settle({
        kind: 'refused',
        code: 'unknown',
        message: 'Not kept',
        status: 0,
      })
    },
  )
  return { saved }
}

/* -------------------------------- Sending --------------------------------- */

let draining = false
let drainAgain = false
let pausedForEpoch = false
let failures = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined

/** The leader sends what the signed-in account has waiting, in requests of up to 100. */
async function drain(): Promise<void> {
  if (draining) {
    drainAgain = true
    return
  }
  draining = true
  try {
    for (;;) {
      if (!isLeading() || !navigator.onLine) return
      /* A device that holds another epoch reads it first; the commands carry their ids, so they wait safely. */
      pausedForEpoch = isRereading()
      if (pausedForEpoch) return
      const account = currentPlayerId()
      if (account !== shownAccount) {
        await restore()
        continue
      }
      const batch = (await waitingFor(account)).slice(0, batchAtMost)
      if (batch.length === 0) return
      if (!(await sendBatch(account, batch))) return
    }
  } finally {
    draining = false
    if (drainAgain) {
      drainAgain = false
      void drain()
    }
  }
}

function retryLater(askedSeconds?: number): void {
  if (retryTimer !== undefined) return
  const wait =
    askedSeconds === undefined
      ? (retryAfterMs[Math.min(failures, retryAfterMs.length - 1)] ?? 30_000)
      : askedSeconds * 1000
  failures += 1
  retryTimer = setTimeout(() => {
    retryTimer = undefined
    void drain()
  }, wait)
}

/** One request; false when nothing came back and the commands wait for the next try. */
async function sendBatch(account: string, batch: readonly Waiting[]): Promise<boolean> {
  const began = performance.now()
  let outcomes: BatchOutcome[]
  try {
    await ensureBackend()
    /* The input carries no actor: never send one account's commands as another's. */
    if (currentPlayerId() !== account) return false
    outcomes = await api.commands({
      commands: batch.map((waiting) => ({
        name: waiting.name,
        commandId: waiting.commandId,
        input: waiting.input,
      })),
    })
  } catch (error) {
    /*
     * No answer, the server's own failure, a lost session or too many
     * requests: nothing is dropped, the same ids go again later. Anything
     * else refused the batch as a whole, which this client never sends.
     */
    const expected =
      error instanceof ApiRequestError &&
      (error.code === 'network' ||
        error.code === 'unauthenticated' ||
        error.code === 'limited' ||
        (error.status !== undefined && error.status >= 500))
    if (!expected) reportCaught(error)
    logSend({
      at: Date.now(),
      commands: batch.length,
      applied: 0,
      refused: 0,
      ms: Math.round(performance.now() - began),
      failed: error instanceof Error ? error.message : String(error),
    })
    retryLater(error instanceof ApiRequestError ? error.retryAfter : undefined)
    return false
  }
  failures = 0
  await forget(outcomes.map((outcome) => outcome.commandId)).catch(reportCaught)
  let refused = 0
  const reasons = new Set<string>()
  for (const outcome of outcomes) {
    const settled: Settled =
      outcome.outcome === 'applied'
        ? { kind: 'applied', wrote: outcome.wrote }
        : {
            kind: 'refused',
            code: outcome.error.code,
            message: outcome.error.message,
            status: outcome.status,
          }
    if (settled.kind === 'refused') {
      refused += 1
      reasons.add(`${settled.code}: ${settled.message}`)
    }
    tell({ kind: 'settled', account, commandId: outcome.commandId, settled })
    settle(outcome.commandId, settled)
  }
  if (refused > 0) showNotSaved(refused)
  logSend({
    at: Date.now(),
    commands: batch.length,
    applied: outcomes.length - refused,
    refused,
    ms: Math.round(performance.now() - began),
    reasons: [...reasons],
  })
  /* An answer that left some out (a store failure mid-batch): those go again. */
  return outcomes.length === batch.length
}

/* ---------------------------- Confirmed first ----------------------------- */

/** Resolves once this tab shows nothing waiting. */
function drained(): Promise<void> {
  if (shown.size === 0) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = onOutbox(() => {
      if (shown.size > 0) return
      stop()
      resolve()
    })
  })
}

/**
 * A confirmed-first command (section 6): never kept, never shown before it is
 * true. It waits for the outbox to drain, so it lands after the taps made
 * before it, then needs the connection: without one it fails at once. Any tab
 * sends it. Resolves to whether it was applied, a failure already reported.
 */
export async function sendConfirmed<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
): Promise<boolean> {
  startOutbox()
  await drained()
  if (!navigator.onLine) {
    reportFailure(new ApiRequestError('network', 'Offline'))
    return false
  }
  try {
    await ensureBackend()
    const [outcome] = await api.commands({
      commands: [{ name, commandId: newCommandId(), input }],
    })
    if (outcome === undefined) throw new ApiRequestError('contract', 'No outcome')
    if (outcome.outcome === 'refused') {
      askHeldAgain()
      reportFailure(refusalError(outcome))
      return false
    }
    if (outcome.wrote.length > 0) applyWrote(outcome.wrote)
    else askHeldAgain()
    return true
  } catch (error) {
    reportFailure(error)
    return false
  }
}

function refusalError(outcome: BatchOutcome & { outcome: 'refused' }): ApiRequestError {
  const code = ApiError.shape.error.shape.code.safeParse(outcome.error.code)
  return new ApiRequestError(
    code.success ? code.data : 'invalid',
    outcome.error.message,
    outcome.status,
  )
}
