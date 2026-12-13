import { ApiRequestError, type CommandOptions } from '@repo/api-client'
import { commands, resourceNames, type CommandInput, type CommandName } from '@repo/domain'
import { api, ensureBackend } from './backend'
import { newCommandId } from './clock'
import { refresh } from './collections'
import { reportFailure } from './errors'
import { askHeldAgain } from './subjects/store'
import { beginWrite, inOrder } from './write-queue'

/*
 * Two write styles (architecture.md 9), through one queue so the API sees
 * commands in the order they were made:
 *
 * - Confirmed first (default): wait for the API, then read back what it
 *   touched. Nothing shows before it is true.
 * - Optimistic: the rows are written locally at once, then sent, and never
 *   read back on success. For match events and presence the local row is
 *   exactly the row the API stores.
 */

/*
 * While screens move to the subjects (piece 9), a write sent here reaches
 * the subjects held as a "since" read (`askHeldAgain`): one command's answer
 * carries no `wrote`, so what it changed is not known here. A tab that does
 * not lead asks nothing; the leader hears the write as any change.
 */

const answerWithin = 20_000

/**
 * Commands go one at a time, so a request that never answers would hold back
 * every write after it: it fails as a lost connection instead.
 */
function answered(
  request: (gaveUp: () => boolean) => Promise<void>,
  onLate: () => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let late = false
    const timer = setTimeout(() => {
      late = true
      reject(new ApiRequestError('network', 'The API did not answer in time'))
    }, answerWithin)
    request(() => late).then(
      () => {
        clearTimeout(timer)
        /* It landed after all, when this client had already given up on it. */
        if (late) onLate()
        resolve()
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
): Promise<void> {
  await ensureBackend()
  for (let attempt = 1; ; attempt += 1) {
    try {
      await api.command(name, input, options)
      return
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
  /** For an optimistic write: lets reads through again. */
  endWrite?: () => void,
): Promise<Delivered> {
  /* Minted here, once: every try of this command carries the same id. */
  const sent: CommandOptions = { ...options, commandId: options.commandId ?? newCommandId() }
  try {
    await inOrder(async () => {
      try {
        await answered(
          /* Retries stay inside this turn of the queue, so the order of commands holds. */
          (gaveUp) => sendOnce(name, input, sent, gaveUp),
          /* Reported as failed, but the API has it: show what is stored. */
          () => void refresh(commands[name].touches).catch(() => undefined),
        )
      } finally {
        /* Before any read back, which would wait for this very write. */
        endWrite?.()
      }
    })
    if (!endWrite) await refresh(commands[name].touches)
    askHeldAgain()
    return { ok: true }
  } catch (error) {
    console.error(`Command "${name}" failed`, error)
    /* A conflict or a missing row means this client's picture is stale, so everything reloads. */
    const stale =
      error instanceof ApiRequestError && (error.code === 'conflict' || error.code === 'notFound')
    await refresh(stale ? resourceNames : commands[name].touches).catch(() => undefined)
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

/**
 * `shown` resolves when the rows are on screen, `saved` when the API has
 * answered. A refusal reads the truth back.
 */
export function sendOptimistic<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  write: () => unknown,
): { shown: Promise<unknown>; saved: Promise<boolean> } {
  const endWrite = beginWrite(commands[name].touches)
  let shown: Promise<unknown>
  try {
    shown = Promise.resolve(write())
  } catch (error) {
    /* Nothing is on its way: reads must not wait for it. */
    endWrite()
    throw error
  }
  /* Queued now, so it keeps its place among the commands made after it. */
  const saved = reported(deliver(name, input, {}, endWrite))
  return { shown, saved }
}

/** Say that what was on screen is no longer what is stored, so the write was not sent. */
export function reportStale(): false {
  reportFailure(new ApiRequestError('conflict', 'It changed since'))
  return false
}
