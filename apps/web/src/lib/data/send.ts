import { ApiRequestError, type CommandOptions } from '@repo/api-client'
import { commands, resourceNames, type CommandInput, type CommandName } from '@repo/domain'
import { api, ensureBackend } from './backend'
import { refresh } from './collections'
import { reportFailure } from './errors'
import { remember, sameValue, type ChangeLabel } from './history'
import { beginWrite, inOrder } from './write-queue'

/*
 * How a command leaves this client. Two styles, on purpose:
 *
 * - Confirmed first (default): wait for the API, then read back what it
 *   touched. Money, trust and anything with rules; nothing shows before it is true.
 * - Optimistic (session-day events, presence, team management and the live
 *   edits of attributes): the rows are written locally at once, identical to
 *   what the API stores, then sent.
 *
 * Both go through one queue, so the API sees them in the order they were made.
 */

/** How long a command may go unanswered before it counts as failed. */
const answerWithin = 20_000

/**
 * Rejects if `request` has not settled in time. Commands go one at a time, so
 * a request that never answers would hold back every write after it without
 * a word: it fails as a lost connection instead, and the queue moves on.
 */
function answered(request: Promise<void>, onLate: () => void): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let late = false
    const timer = setTimeout(() => {
      late = true
      reject(new ApiRequestError('network', 'The API did not answer in time'))
    }, answerWithin)
    request.then(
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

async function deliver<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions,
  /** For an optimistic write: lets reads through again. */
  endWrite?: () => void,
): Promise<boolean> {
  try {
    await inOrder(async () => {
      try {
        await answered(
          ensureBackend().then(() => api.command(name, input, options)),
          /* Reported as failed, but the API has it: show what is stored. */
          () => void refresh(commands[name].touches).catch(() => undefined),
        )
      } finally {
        /* Before any read back, which would wait for this very write. */
        endWrite?.()
      }
    })
    if (!endWrite) await refresh(commands[name].touches)
    return true
  } catch (error) {
    reportFailure(error)
    /* The notice speaks to the person; this keeps what the API said, for whoever looks into it. */
    console.error(`Command "${name}" failed`, error)
    /*
     * Replace whatever is on screen with what the API really has. A conflict or
     * a missing row means this client's picture is stale, so everything reloads.
     */
    const stale =
      error instanceof ApiRequestError && (error.code === 'conflict' || error.code === 'notFound')
    await refresh(stale ? resourceNames : commands[name].touches).catch(() => undefined)
    return false
  }
}

/** Confirmed first. Resolves to whether it was applied. */
export function send<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: CommandOptions = {},
): Promise<boolean> {
  return deliver(name, input, options)
}

/**
 * Optimistic: `write` puts the rows on screen now, and the command follows.
 * `shown` resolves when they are on screen, `saved` when the API has answered.
 * A refusal reads the truth back.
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
  const saved = deliver(name, input, {}, endWrite)
  return { shown, saved }
}

/** Say that an undo lost to someone else's change. */
export function reportStale(): false {
  reportFailure(new ApiRequestError('conflict', 'It changed since'))
  return false
}

/**
 * A confirmed change of one value that can be put back. The undo is the same
 * command with the old value, and only while the value is still what this
 * change made it.
 */
export async function reversible<Value>(change: {
  label: ChangeLabel
  read: () => Value | undefined
  write: (value: Value) => Promise<boolean>
  next: Value
  announce?: boolean
}): Promise<boolean> {
  const { read, write, next, label, announce } = change
  const before = read()
  if (!(await write(next))) return false
  /* As stored, which may be a normalized form of what was sent. */
  const after = read()
  if (before === undefined || after === undefined || sameValue(before, after)) return true
  remember({
    label,
    ...(announce === undefined ? {} : { announce }),
    undo: () => (sameValue(read(), after) ? write(before) : Promise.resolve(reportStale())),
    redo: () => (sameValue(read(), before) ? write(after) : Promise.resolve(reportStale())),
  })
  return true
}
