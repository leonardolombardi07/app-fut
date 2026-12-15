import { ApiRequestError } from '@repo/api-client'
import {
  ApiError,
  commands,
  type BatchOutcome,
  type CommandInput,
  type CommandName,
  type Wrote,
  isHistoryResource,
  retryAfterIn,
} from '@repo/domain'
import { createTransaction, type Transaction } from '@tanstack/react-db'
import { reportCaught } from '@/lib/telemetry'
import { api, ensureBackend } from '../backend'
import { newCommandId } from '../clock'
import { reportFailure } from '../errors'
import { currentPlayerId } from '../persona'
import { showNotSaved } from '../toast-store'
import { layerOf } from './collections'
import { countPendingWith, countRefused } from './counters'
import { isLeading, onLeading, openTabs, tabId } from './leader'
import {
  forget,
  isNotSent,
  keep,
  markNotSent,
  markRefused,
  replaceNotSent,
  waitingFor,
  waitingOne,
  type Mutation,
  type Waiting,
} from './outbox-storage'
import {
  applyWrote,
  askHeldAgain,
  isRereading,
  onStore,
  whenStoreOpen,
  whenVisibleHere,
  whenWroteHere,
} from './store'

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
 * - A command older than thirty days is not sent (`tooOldToSend`, owner
 *   2026-12-12): undone like a refusal, kept, and listed as not sent, for the
 *   person to send again as a new command or to discard.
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
  /* An organizer's, or a player's own that no entry rule weighs (`answerSession` in commands.ts). */
  'answerSession',
  'changeTeams',
  'planNextMatch',
  'createTeamDraft',
  'createCompetitionTeamDraft',
  'changeTeamDraft',
  'renameTeamDraft',
  'removeTeamDraft',
  'restoreTeamDraft',
  'setAttributes',
  'setPlaystyles',
  /* A pelada's game only: a championship's start (`startMatch`) and end stay confirmed. */
  'startSessionMatch',
  'finishMatch',
  'reopenMatch',
  /* Signing players up for a championship or taking them off; its teams stay confirmed. */
  'changeCompetitionPlayers',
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
  /* Refused and kept to be read, listed with those not sent ("Kept refusals" below). */
  | { kind: 'kept'; code: string; message: string; status: number }
  /* The account changed: kept for when it signs in again, gone from this screen. */
  | { kind: 'setAside' }
  /* Too old to send: kept and listed as not sent, gone from the screen's rows. */
  | { kind: 'notSent' }

type Shown = {
  waiting: Waiting
  settle: (settled: Settled) => void
}

/** Every waiting command this tab shows, by command id, in the order they were made. */
const shown = new Map<string, Shown>()
let shownAccount: string | undefined
/**
 * The account's commands that are no longer sent, by command id. Apart from
 * `shown`: nothing waits on them (a confirmed command waits for `shown` to
 * empty), and they lay nothing over the rows.
 */
const notSent = new Map<string, Waiting>()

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

/** What this tab lists as not sent, oldest first. */
export function notSentShown(): readonly Waiting[] {
  return [...notSent.values()].sort((a, b) => a.madeAt - b.madeAt)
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
  /* The executor runs at once, so the command is shown before this returns. */
  const outcome = new Promise<Settled>((resolve) => {
    shown.set(waiting.commandId, { waiting, settle: resolve })
  })
  const settledHere = outcome.then((settled) => {
    shown.delete(waiting.commandId)
    changed()
    return settled
  })
  changed()
  if (waiting.rows.length === 0) return
  /* The collections open with the device; a tap made before that shows as soon as they do. */
  void whenStoreOpen().then(() => {
    layOver(waiting, settledHere)
  })
}

function layOver(waiting: Waiting, settledHere: Promise<Settled>): void {
  const day = answeredDay(waiting)
  /*
   * Committed only once its outcome is here and its rows are shown. A
   * committing (persisting) transaction holds back every synced row of its
   * collections, so the rows a command wrote could not show before its own
   * layer lifted; left pending, they land beneath it and it lifts onto them.
   */
  const transaction = createTransaction({ autoCommit: false, mutationFn: () => Promise.resolve() })
  try {
    transaction.mutate(() => {
      for (const row of waiting.rows) writeOver(row)
    })
  } catch (error) {
    /* A row this build cannot show: the command still waits and is sent. */
    reportCaught(error)
    void settledHere.then(() => askedAfter.delete(waiting.commandId))
    return
  }
  if (transaction.mutations.length === 0) {
    void settledHere.then(() => askedAfter.delete(waiting.commandId))
    return
  }
  if (day !== undefined) holdWithDay(day)
  void settledHere.then(async (settled) => {
    if (settled.kind !== 'applied') {
      if (day !== undefined) void liftWithDay(day)
      /* The refusal, already counted by the leader; nothing to report here. */
      rollBack(transaction)
      return
    }
    /* Until its rows are here and shown, or the layer would lift onto the rows before it. */
    await whenWroteHere(settled.wrote)
    await whenVisibleHere()
    await whenAskedAfter(waiting.commandId)
    if (day !== undefined) await liftWithDay(day)
    transaction.commit().catch(() => undefined)
  })
}

function rollBack(transaction: Transaction): void {
  try {
    transaction.rollback()
  } catch {
    /* Already gone with another one over the same rows. */
  }
}

/*
 * The answers of one day lift together. The API stamps an answer when it
 * applies it, later than the device's own time on a tap still waiting here:
 * lifted alone, a confirmed answer would sort behind the answers tapped after
 * it, and the list would jump until they are saved too (C28.1). So an answer's
 * layer stays until every answer to its day laid over here is through, then
 * all lift in one pass, in the order the API stamped: the order they were made.
 */
const answersHeld = new Map<string, { laid: number; lift: (() => void)[] }>()

/** The day an answer is to, for a waiting `answerSession`. */
function answeredDay(waiting: Waiting): string | undefined {
  if (waiting.name !== 'answerSession') return undefined
  const input: unknown = waiting.input
  if (typeof input !== 'object' || input === null || !('sessionId' in input)) return undefined
  return typeof input.sessionId === 'string' ? input.sessionId : undefined
}

function holdWithDay(day: string): void {
  const held = answersHeld.get(day)
  if (held === undefined) answersHeld.set(day, { laid: 1, lift: [] })
  else held.laid += 1
}

/** One answer is through: resolves when the day's last one is, all at once. */
function liftWithDay(day: string): Promise<void> {
  const held = answersHeld.get(day)
  if (held === undefined) return Promise.resolve()
  held.laid -= 1
  if (held.laid > 0) return new Promise((resolve) => held.lift.push(resolve))
  answersHeld.delete(day)
  for (const lift of held.lift) lift()
  return Promise.resolve()
}

function writeOver(row: Mutation): void {
  const layer = layerOf(row.resource)
  if (layer === undefined) return
  if ('put' in row) {
    if (!layer.put(row.put))
      reportCaught(new Error(`An optimistic ${row.resource} row failed its schema`))
  } else layer.remove(row.remove)
}

/** Every tab applies what the account's commands wrote, whoever made them. */
function settle(commandId: string, settled: Settled): void {
  if (settled.kind === 'applied') {
    if (settled.wrote.length > 0) applyWrote(settled.wrote)
    else askHeldAgain()
    const waiting = shown.get(commandId)?.waiting
    if (waiting !== undefined) {
      const asked = askNamedAgain(waiting.name)
      /*
       * Only rows in a history kind wait for the lists: those are read by
       * query, not held. A board tap's rows are all in held subjects, so its
       * layer lifts as soon as they are here, never on a list's answer.
       */
      if (waiting.rows.some((row) => isHistoryResource(row.resource))) {
        askedAfter.set(commandId, asked)
      }
    }
  } else if (settled.kind === 'refused' || settled.kind === 'kept') {
    askHeldAgain()
    /* Said where it was tapped (section 6): the person is looking at this tab. */
    if (shown.get(commandId)?.waiting.tab === tabId) notSavedHere(1, settled.kind === 'kept')
  }
  if (settled.kind === 'notSent') listNotSent(commandId)
  else if (settled.kind === 'kept') {
    listNotSent(commandId, { code: settled.code, message: settled.message })
  } else if (notSent.delete(commandId)) changed()
  shown.get(commandId)?.settle(settled)
}

/* Refusals told in one turn are said in one toast; `listed` of them are kept to be read. */
let notSavedCount = 0
let listedCount = 0

function notSavedHere(count: number, listed: boolean): void {
  if (count === 0) return
  const first = notSavedCount === 0
  notSavedCount += count
  if (listed) listedCount += count
  if (!first) return
  queueMicrotask(() => {
    const said = notSavedCount
    const kept = listedCount
    notSavedCount = 0
    listedCount = 0
    showNotSaved(said, kept)
  })
}

/**
 * The named queries answered from what an applied command touches: the
 * account's own writes are not heard back on the socket, so each tab asks
 * them itself, as a confirmed command does (`send.ts`). A tagged answer still
 * current costs a `304`. Dynamic: the named queries reach the store.
 */
function askNamedAgain(name: string): Promise<void> {
  if (!isCommandName(name)) return Promise.resolve()
  const { touches } = commands[name]
  return import('../named-queries').then(({ askAgain }) => askAgain(touches), reportCaught)
}

/**
 * What each applied command asked again, which its layer waits for: a list
 * read by query (a group's history) has the row before the layer lifts, so
 * it never blinks out. Bounded: a list that does not answer lets it go.
 */
const askedAfter = new Map<string, Promise<void>>()
const askedWaitAtMostMs = 10_000

function whenAskedAfter(commandId: string): Promise<void> {
  const asked = askedAfter.get(commandId)
  askedAfter.delete(commandId)
  if (asked === undefined) return Promise.resolve()
  return Promise.race([
    asked,
    new Promise<void>((resolve) => setTimeout(resolve, askedWaitAtMostMs)),
  ])
}

/** A kept command's name is a string: one of another build may be gone from this contract. */
function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(commands, name)
}

/** List a command as not sent, or as refused and kept: from what this tab shows, else from storage. */
function listNotSent(commandId: string, refused?: Waiting['refused']): void {
  const waiting = shown.get(commandId)?.waiting
  if (waiting !== undefined) {
    notSent.set(commandId, refused === undefined ? waiting : { ...waiting, refused })
    changed()
    return
  }
  void waitingOne(commandId).then((kept) => {
    if (kept === undefined || kept.account !== shownAccount) return
    notSent.set(commandId, refused === undefined ? kept : { ...kept, refused })
    changed()
  }, reportCaught)
}

/* ------------------------------ Between tabs ------------------------------ */

type Told =
  | { kind: 'added'; account: string; commandId: string }
  | { kind: 'settled'; account: string; commandId: string; settled: Settled }
  /* A command not sent was sent again or discarded: no longer listed. */
  | { kind: 'gone'; account: string; commandId: string }
  /* A confirmed command waits: the leader tries what waits now, not at its next retry. */
  | { kind: 'tryNow'; account: string }
  /* The leader's send got no answer: what waits cannot go yet. */
  | { kind: 'stuck'; account: string }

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
  if (told.kind === 'gone') {
    if (notSent.delete(told.commandId)) changed()
    return
  }
  if (told.kind === 'tryNow') {
    if (isLeading()) tryNow()
    return
  }
  if (told.kind === 'stuck') {
    for (const listener of stuckListeners) listener()
    return
  }
  void waitingOne(told.commandId).then((waiting) => {
    if (waiting !== undefined && waiting.account === shownAccount) place(waiting, Date.now())
    if (isLeading()) void drain()
  })
}

/* --------------------------------- Start ---------------------------------- */

let started = false

/** Show what the account has waiting, and send it if this tab leads. */
export function startOutbox(): void {
  if (started) return
  started = true
  countPendingWith(() => {
    const made = [...shown.values()].map((entry) => entry.waiting.madeAt)
    return { count: made.length, oldestMadeAt: made.length === 0 ? undefined : Math.min(...made) }
  })
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('outbox')
    channel.onmessage = (event: MessageEvent<Told>) => {
      heard(event.data)
    }
  }
  onLeading(() => {
    void reconcile()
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
    notSent.clear()
    shownAccount = account
  }
  try {
    const now = Date.now()
    for (const waiting of await waitingFor(account)) place(waiting, now)
  } catch (error) {
    reportCaught(error)
  }
  changed()
  void drain()
}

/**
 * A kept command goes over the rows, or, too old to send, in the list of
 * those not sent: a device opened after a month away shows no month-old tap
 * as if it were about to land.
 */
function place(waiting: Waiting, now: number): void {
  if (!isNotSent(waiting, now)) {
    show(waiting)
    return
  }
  if (shown.has(waiting.commandId)) return
  notSent.set(waiting.commandId, waiting)
  changed()
}

/**
 * Match what this tab shows to what is kept: a leader that closed between
 * forgetting answered commands and telling the other tabs left them shown as
 * waiting. Gone from storage means answered, and how is not known here, so
 * the layer goes and every held subject asks "since" (it holds the truth).
 */
async function reconcile(): Promise<void> {
  if (shownAccount === undefined || shown.size === 0) return
  let kept: Set<string>
  try {
    kept = new Set((await waitingFor(shownAccount)).map((waiting) => waiting.commandId))
  } catch (error) {
    reportCaught(error)
    return
  }
  let gone = false
  for (const [commandId, entry] of [...shown]) {
    if (kept.has(commandId)) continue
    gone = true
    entry.settle({ kind: 'applied', wrote: [] })
  }
  if (gone) askHeldAgain()
}

/** Sign-out: the account's waiting commands go with it, as its rows do. */
export async function forgetAccount(account: string): Promise<void> {
  const waiting = await waitingFor(account)
  await forget(waiting.map((entry) => entry.commandId))
  if (account === shownAccount) {
    for (const entry of shown.values()) entry.settle({ kind: 'setAside' })
    shown.clear()
    notSent.clear()
    changed()
  }
}

/* ------------------------------- Not sent --------------------------------- */

/**
 * The leader stops sending commands too old to send: marked in storage (the
 * stop stays), undone on every tab, listed as not sent. Marked or not, the
 * batch below leaves them out by the same rule.
 */
async function stopSending(account: string, old: readonly Waiting[], now: number): Promise<void> {
  if (old.length === 0) return
  await markNotSent(
    old.map((waiting) => waiting.commandId),
    now,
  ).catch(reportCaught)
  const settled: Settled = { kind: 'notSent' }
  for (const waiting of old) {
    countRefused('notSent')
    tell({ kind: 'settled', account, commandId: waiting.commandId, settled })
    settle(waiting.commandId, settled)
  }
}

/**
 * Send a command that was not sent, as a new command: a new id and the same
 * input, made now. Its caller-made ids stay, so had the first try landed
 * unanswered the API refuses this one instead of applying it twice. It lays
 * no rows over the screen: the month-old rows it was made with would hide
 * what changed since; what it writes comes back with its answer. Resolves to
 * whether it is now waiting to be sent (false when another tab took it first).
 */
export async function sendAgain(commandId: string): Promise<boolean> {
  const old = notSent.get(commandId)
  if (old === undefined) return false
  const fresh: Waiting = {
    commandId: newCommandId(),
    account: old.account,
    name: old.name,
    input: old.input,
    rows: [],
    madeAt: Date.now(),
  }
  let replaced: boolean
  try {
    replaced = await replaceNotSent(commandId, fresh)
  } catch (error) {
    reportFailure(error)
    return false
  }
  notSent.delete(commandId)
  tell({ kind: 'gone', account: old.account, commandId })
  if (!replaced) {
    changed()
    return false
  }
  show(fresh)
  tell({ kind: 'added', account: fresh.account, commandId: fresh.commandId })
  if (isLeading()) void drain()
  return true
}

/** Let a command that was not sent go: forgotten on this device, never sent. */
export async function discardNotSent(commandId: string): Promise<void> {
  const old = notSent.get(commandId)
  if (old === undefined) return
  try {
    await forget([commandId])
  } catch (error) {
    reportFailure(error)
    return
  }
  notSent.delete(commandId)
  tell({ kind: 'gone', account: old.account, commandId })
  changed()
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
    tab: tabId,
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
      /* The shell's count reads what is kept: shown before it was, it is counted now. */
      changed()
      if (isLeading()) void drain()
    },
    (error: unknown) => {
      /* Not kept, so never sent: undone at once and said as a refusal would be. */
      reportCaught(error)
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

/*
 * One sender at a time on this browser, of any build: the leaders of two
 * builds (each leads its own generation of tabs, `leader.ts`) share the
 * outbox. Each reads the batch under the lock, so one never sends what the
 * other just sent and forgot; a command sent twice anyway is applied once.
 */
const sendLock = 'outbox-send'

/** Read and send one batch; false when there was nothing to send or it did not go. */
async function sendOneBatch(account: string): Promise<boolean> {
  async function send(): Promise<boolean> {
    const now = Date.now()
    const batch = (await waitingFor(account))
      .filter((waiting) => !isNotSent(waiting, now))
      .slice(0, batchAtMost)
    if (batch.length === 0) return false
    return await sendBatch(account, batch)
  }
  if (!('locks' in navigator)) return await send()
  return await navigator.locks.request(sendLock, send)
}

/** The leader sends what the signed-in account has waiting, in requests of up to 100. */
async function drain(): Promise<void> {
  if (draining) {
    drainAgain = true
    return
  }
  draining = true
  try {
    for (;;) {
      if (!isLeading()) return
      const account = currentPlayerId()
      if (account !== shownAccount) {
        await restore()
        continue
      }
      const kept = await waitingFor(account)
      const now = Date.now()
      /* Before anything else, offline too: a month-old tap is listed as not sent at once. */
      await stopSending(
        account,
        kept.filter((waiting) => waiting.notSentAt === undefined && isNotSent(waiting, now)),
        now,
      )
      if (!navigator.onLine) return
      /* A device that holds another epoch reads it first; the commands carry their ids, so they wait safely. */
      pausedForEpoch = isRereading()
      if (pausedForEpoch) return
      if (!(await sendOneBatch(account))) return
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
    sendFailed(account)
    return false
  }
  failures = 0
  const kept = outcomes.some((outcome) => outcome.outcome === 'refused')
    ? keptRefusals(batch, outcomes, await refusedStartsOf(account))
    : new Set<string>()
  const answered = outcomes.filter((outcome) => !kept.has(outcome.commandId))
  await forget(answered.map((outcome) => outcome.commandId)).catch(reportCaught)
  await markRefused(
    outcomes.flatMap((outcome) =>
      outcome.outcome === 'refused' && kept.has(outcome.commandId)
        ? [{ commandId: outcome.commandId, ...outcome.error }]
        : [],
    ),
    Date.now(),
  ).catch(reportCaught)
  let refused = 0
  /* Refused taps whose tab is gone (closed, reloaded, or an older record): the leader says them. */
  const orphans: { tab: string; listed: boolean }[] = []
  const reasons = new Set<string>()
  for (const outcome of outcomes) {
    const settled: Settled =
      outcome.outcome === 'applied'
        ? { kind: 'applied', wrote: outcome.wrote }
        : {
            kind: kept.has(outcome.commandId) ? 'kept' : 'refused',
            code: outcome.error.code,
            message: outcome.error.message,
            status: outcome.status,
          }
    if (settled.kind === 'refused' || settled.kind === 'kept') {
      countRefused(settled.code)
      refused += 1
      const tab = batch.find((waiting) => waiting.commandId === outcome.commandId)?.tab
      if (tab !== tabId) orphans.push({ tab: tab ?? '', listed: settled.kind === 'kept' })
      reasons.add(`${settled.code}: ${settled.message}`)
    }
    tell({ kind: 'settled', account, commandId: outcome.commandId, settled })
    settle(outcome.commandId, settled)
  }
  if (orphans.length > 0) {
    const open = await openTabs()
    const gone = orphans.filter((orphan) => open?.has(orphan.tab) !== true)
    notSavedHere(gone.filter((orphan) => !orphan.listed).length, false)
    notSavedHere(gone.filter((orphan) => orphan.listed).length, true)
  }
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

/* ----------------------------- Kept refusals ------------------------------ */

/*
 * A game started with no connection (`startSessionMatch`) may be refused
 * when the connection returns: someone else's game was on, or the day was
 * closed. Then everything logged in it is refused too (its game does not
 * exist), and its end. None of it vanishes in silence: the start, what
 * depended on it, and a refused end of a game are kept on the device, off
 * the screen (which shows the truth read again) and never sent again, and
 * listed beside the actions not sent for the person to read and let go
 * (`not-sent-actions.tsx`). Any other refusal is undone and said, as before.
 */

/**
 * The games whose start was refused, kept on the device (`markRefused`): what
 * was logged in them is known as theirs in a later batch, by another leader
 * or after the browser was closed between the two.
 */
async function refusedStartsOf(account: string): Promise<Set<string>> {
  const starts = new Set<string>()
  try {
    for (const waiting of await waitingFor(account)) {
      const matchId = matchIdOf(waiting.input)
      if (waiting.name === 'startSessionMatch' && waiting.refused !== undefined && matchId) {
        starts.add(matchId)
      }
    }
  } catch (error) {
    reportCaught(error)
  }
  return starts
}

function matchIdOf(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null || !('matchId' in input)) return undefined
  return typeof input.matchId === 'string' ? input.matchId : undefined
}

/** The refusals of a batch that are kept, by command id, in the order the commands were made. */
function keptRefusals(
  batch: readonly Waiting[],
  outcomes: readonly BatchOutcome[],
  refusedStarts: Set<string>,
): Set<string> {
  const kept = new Set<string>()
  for (const outcome of outcomes) {
    if (outcome.outcome !== 'refused') continue
    const waiting = batch.find((one) => one.commandId === outcome.commandId)
    if (waiting === undefined) continue
    const matchId = matchIdOf(waiting.input)
    if (waiting.name === 'startSessionMatch') {
      if (matchId !== undefined) refusedStarts.add(matchId)
      kept.add(waiting.commandId)
    } else if (
      waiting.name === 'finishMatch' ||
      (matchId !== undefined && refusedStarts.has(matchId))
    ) {
      kept.add(waiting.commandId)
    }
  }
  return kept
}

/* ---------------------------- Confirmed first ----------------------------- */

/** How long a confirmed command waits, for the taps before it and for its own answer. */
const confirmedWithin = 20_000
const confirmedTries = 3
const confirmedRetryAfterMs = 400

/**
 * Resolves to whether this tab showed nothing waiting within `ms`: a
 * confirmed command (here and `send.ts`) goes after the taps made before it.
 */
export function whenDrained(ms: number): Promise<boolean> {
  if (shown.size === 0) return Promise.resolve(true)
  return new Promise((resolve) => {
    function done(drained: boolean): void {
      clearTimeout(timer)
      stopShown()
      stuckListeners.delete(stuck)
      resolve(drained)
    }
    const timer = setTimeout(() => {
      done(false)
    }, ms)
    const stopShown = onOutbox(() => {
      if (shown.size === 0) done(true)
    })
    /*
     * The taps before it are tried now; if that try gets no answer they
     * cannot go, and neither can it: it fails at once, not after `ms` of
     * silence (C28.1). Its caller says so; the taps stay and go later.
     */
    function stuck(): void {
      done(false)
    }
    stuckListeners.add(stuck)
    if (isLeading()) tryNow()
    else if (shownAccount !== undefined) tell({ kind: 'tryNow', account: shownAccount })
  })
}

const stuckListeners = new Set<() => void>()

/** A send got no answer: every tab's confirmed command waiting on it gives up. */
function sendFailed(account: string): void {
  for (const listener of stuckListeners) listener()
  tell({ kind: 'stuck', account })
}

/** The leader sends what waits now, not at its next retry. */
function tryNow(): void {
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer)
    retryTimer = undefined
  }
  void drain()
}

/** No answer, or the server's own failure: the command may or may not have been applied. */
function unanswered(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === 'network' || (error.status !== undefined && error.status >= 500))
  )
}

/** Apply what a confirmed command's outcome says, whether or not the caller still waits. */
function confirmedOutcome(outcome: BatchOutcome): boolean {
  if (outcome.outcome === 'refused') {
    askHeldAgain()
    return false
  }
  if (outcome.wrote.length > 0) applyWrote(outcome.wrote)
  else askHeldAgain()
  return true
}

/**
 * A confirmed-first command (section 6): never kept, never shown before it is
 * true. It needs the connection, so without one it fails at once; it waits
 * for the taps made before it to be sent, so it lands after them. It is sent
 * as `send.ts` sends: again when no answer came, always under one command id
 * (the API applies an id once), and given up after `confirmedWithin`, failing
 * as a lost connection; what lands after that is applied all the same. Any
 * tab sends it. Resolves to whether it was applied, a failure already reported.
 */
export async function sendConfirmed<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
): Promise<boolean> {
  startOutbox()
  if (!navigator.onLine) {
    reportFailure(new ApiRequestError('network', 'Offline'))
    return false
  }
  const began = Date.now()
  if (!(await whenDrained(confirmedWithin))) {
    reportFailure(new ApiRequestError('network', 'Earlier actions are still waiting'))
    return false
  }
  /* Minted once: every try carries the same id. */
  const commandId = newCommandId()
  /* Set when the caller stops waiting: no retry after that. */
  const gave = { up: false }
  const sending = (async (): Promise<BatchOutcome> => {
    await ensureBackend()
    for (let attempt = 1; ; attempt += 1) {
      try {
        const [outcome] = await api.commands({ commands: [{ name, commandId, input }] })
        if (outcome === undefined) throw new ApiRequestError('contract', 'No outcome')
        return outcome
      } catch (error) {
        if (attempt >= confirmedTries || !unanswered(error) || gave.up) throw error
        await new Promise((resume) => setTimeout(resume, confirmedRetryAfterMs * attempt))
      }
    }
  })()
  const left = Math.max(0, confirmedWithin - (Date.now() - began))
  let timer: ReturnType<typeof setTimeout> | undefined
  const gaveUp = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => {
      resolve('late')
    }, left)
  })
  try {
    const first = await Promise.race([sending, gaveUp])
    if (first === 'late') {
      gave.up = true
      /* It may still land: what it wrote reaches the screen then. */
      sending.then(confirmedOutcome, () => undefined)
      reportFailure(new ApiRequestError('network', 'The API did not answer in time'))
      return false
    }
    const applied = confirmedOutcome(first)
    if (!applied && first.outcome === 'refused') reportFailure(refusalError(first))
    return applied
  } catch (error) {
    reportFailure(error)
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** A refused outcome as the error a single command's refusal throws. */
export function refusalError(outcome: BatchOutcome & { outcome: 'refused' }): ApiRequestError {
  const code = ApiError.shape.error.shape.code.safeParse(outcome.error.code)
  const said = code.success ? code.data : 'invalid'
  return new ApiRequestError(
    said,
    outcome.error.message,
    outcome.status,
    undefined,
    /* A batch's refusal has no `Retry-After` of its own: its message names the seconds. */
    said === 'limited' ? retryAfterIn(outcome.error.message) : undefined,
  )
}
