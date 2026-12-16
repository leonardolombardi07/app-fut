import { ApiRequestError, type CommandOptions } from '@repo/api-client'
import { resourceNames, type CommandInput, type CommandName, type Wrote } from '@repo/domain'
import { api, ensureBackend } from './backend'
import { newCommandId } from './clock'
import { askAfterWrite, askAgain } from './named-queries'
import { reportFailure } from './errors'
import { prototypeEnabled } from './prototype'
import { signedIn } from './real-api'
import { refusalError, whenDrained } from './subjects/outbox'
import { applyWrote, askHeldAgain, storeMode, whenWroteHere } from './subjects/store'
import { inOrder } from './write-queue'

/*
 * Confirmed first (architecture.md 9), the default write: wait for the API,
 * then read back what it touched. Nothing shows before it is true. The
 * optimistic commands go through the outbox instead (`send-waiting.ts`); a
 * confirmed command waits for the taps made before it to be sent, so the API
 * sees them first: closing a day counts who was marked there, a charge
 * counts who answered.
 */

/*
 * A confirmed write is sent as a batch of one, whose outcome says what it
 * wrote: those subjects are moved here at once (`applyWrote`), and the
 * command resolves only once this tab holds them, so a screen that reads
 * subjects has changed when the caller goes on (navigates, closes a sheet).
 * A command sent as someone else (`actor`, a link guest) or signed out goes
 * alone, as before: its answer carries no `wrote`, so every held subject
 * asks "since".
 */

const answerWithin = 20_000

/**
 * Commands go one at a time, so a request that never answers would hold back
 * every write after it: it fails as a lost connection instead.
 */
function answered<T>(
  request: (gaveUp: () => boolean) => Promise<T>,
  onLate: () => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let late = false
    const timer = setTimeout(() => {
      late = true
      reject(new ApiRequestError('network', 'The API did not answer in time'))
    }, answerWithin)
    request(() => late).then(
      (value) => {
        clearTimeout(timer)
        /* It landed after all, when this client had already given up on it. */
        if (late) onLate()
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

const tries = 3
const retryAfter = 400

/** No answer, or the server's own failure: the command may or may not have been applied. */
function unanswered(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === 'network' || (error.status !== undefined && error.status >= 500))
  )
}

/**
 * Send a command, again if no answer came, always under one command id: the
 * API applies an id once, so a retry of what did arrive changes nothing.
 */
async function sendOnce<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions,
  gaveUp: () => boolean,
): Promise<readonly Wrote[] | undefined> {
  await ensureBackend()
  for (let attempt = 1; ; attempt += 1) {
    try {
      /* The batch is a signed-in device's (the API refuses it signed out). */
      if (options.actor !== undefined || !(prototypeEnabled || signedIn())) {
        await api.command(name, input, options)
        return undefined
      }
      const commandId = options.commandId ?? newCommandId()
      const [outcome] = await api.commands({ commands: [{ name, commandId, input }] })
      if (outcome === undefined) throw new ApiRequestError('contract', 'No outcome')
      if (outcome.outcome === 'refused') throw refusalError(outcome)
      return outcome.wrote
    } catch (error) {
      if (attempt >= tries || !unanswered(error) || gaveUp()) throw error
      await new Promise((resume) => setTimeout(resume, retryAfter * attempt))
    }
  }
}

/** How a command ended, for a caller that says itself what went wrong. */
export type Delivered = { ok: true } | { ok: false; error: unknown }

async function deliver<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions,
): Promise<Delivered> {
  /* Minted here, once: every try of this command carries the same id. */
  const sent: CommandOptions = { ...options, commandId: options.commandId ?? newCommandId() }
  try {
    let wrote: readonly Wrote[] | undefined
    await inOrder(async () => {
      /* With no connection it fails as it would have; with one, the taps before it land first. */
      if (navigator.onLine && !(await whenDrained(answerWithin))) {
        throw new ApiRequestError('network', 'Earlier actions are still waiting')
      }
      wrote = await answered(
        /* Retries stay inside this turn of the queue, so the order of commands holds. */
        (gaveUp) => sendOnce(name, input, sent, gaveUp),
        /* Reported as failed, but the API has it: show what is stored. */
        () => void askAfterWrite(undefined).catch(() => undefined),
      )
    })
    /*
     * The prototype runs a backend in each tab, each its own epoch: what a
     * follower's backend wrote is numbered in another timeline than the
     * leader holds, so it is asked "since" instead (the API keeps one log).
     */
    const ours = wrote !== undefined && !(prototypeEnabled && storeMode() === 'follower')
    if (ours && wrote !== undefined && wrote.length > 0) applyWrote(wrote)
    else askHeldAgain()
    await askAfterWrite(ours ? wrote : undefined)
    if (ours && wrote !== undefined) await whenWroteHere(wrote)
    return { ok: true }
  } catch (error) {
    console.error(`Command "${name}" failed`, error)
    /*
     * A conflict or a missing row means this client's picture is stale, so
     * everything reloads; but not a conflict whose reason says a rule refused
     * it while the screen is right (C30.8). An older API sends no reason.
     */
    const stale =
      error instanceof ApiRequestError &&
      (error.code === 'notFound' || (error.code === 'conflict' && error.reason?.kind !== 'refused'))
    /*
     * A refusal wrote nothing, but what was on screen may be out of date (a
     * conflict, a row gone); with no answer it may have landed after all.
     */
    if (stale || unanswered(error)) await askAgain(resourceNames).catch(() => undefined)
    askHeldAgain()
    return { ok: false, error }
  }
}

/** Reports a failure, so a command never throws into an event handler. */
async function reported(delivering: Promise<Delivered>): Promise<boolean> {
  const delivered = await delivering
  if (!delivered.ok) reportFailure(delivered.error)
  return delivered.ok
}

/** Confirmed first. Resolves to whether it was applied. */
export function send<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions = {},
): Promise<boolean> {
  return reported(deliver(name, input, options))
}

/**
 * Confirmed first, like `send`, but a failure is the caller's to say: the
 * upload queue waits out a `limited` and sends the same command id again.
 */
export function sendUnreported<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions,
): Promise<Delivered> {
  return deliver(name, input, options)
}

/** Say that what was on screen is no longer what is stored, so the write was not sent. */
export function reportStale(): false {
  reportFailure(
    new ApiRequestError('conflict', 'It changed since', undefined, undefined, undefined, {
      id: 'changed',
      kind: 'stale',
    }),
  )
  return false
}
