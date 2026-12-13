/*
 * A screen's data that could not be read is a network's story, not a crash:
 * the screen says "could not load" and offers to try again, and no bug report
 * is filed. Told apart by name and fields, so this file imports nothing and
 * the first script's error screen can use it without the data layer.
 */

/**
 * A read the API could not answer: no answer at all (offline), asked to
 * wait, or the server's own
 * failure (which the server reports itself). A refusal or an answer of the
 * wrong shape is a bug and stays one.
 */
export function isLoadFailure(caught: unknown): boolean {
  const error = askedFor(caught)
  if (!(error instanceof Error)) return false
  if (error.name !== 'ApiRequestError') return false
  const code: unknown = Reflect.get(error, 'code')
  const status: unknown = Reflect.get(error, 'status')
  return (
    code === 'network' ||
    code === 'limited' ||
    code === 'unavailable' ||
    (typeof status === 'number' && status >= 500)
  )
}

/**
 * A load failure someone else already tells of, so the web files no report:
 * the network's (no answer, asked to wait) is nobody's bug, and a 5xx in the API's own error shape was reported by the
 * API (`apps/api/src/observe.ts`, `reportFailure`). A 5xx in any other shape
 * never reached the API's code (the platform's 502 or 504, a function that
 * did not start): only the web can tell of it, so it is still reported.
 */
export function toldElsewhere(caught: unknown): boolean {
  const error = askedFor(caught)
  if (!isLoadFailure(error) || !(error instanceof Error)) return false
  return Reflect.get(error, 'code') !== 'contract'
}

/**
 * A subject that could not be read (`SubjectLoadFailed`) is judged by what
 * its ask failed with, so it falls under the same rule as a named query: a
 * lost connection says "could not load" and files no report.
 */
function askedFor(error: unknown): unknown {
  if (!(error instanceof Error) || error.name !== 'SubjectLoadFailed') return error
  return error.cause
}
