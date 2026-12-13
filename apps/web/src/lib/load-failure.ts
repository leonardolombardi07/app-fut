/*
 * A screen's data that could not be read is a network's story, not a crash:
 * the screen says "could not load" and offers to try again, and no bug report
 * is filed. Told apart by name and fields, so this file imports nothing and
 * the first script's error screen can use it without the data layer.
 */

/**
 * The old lists' failure (`DataLoadFailed`), or a read the API could not
 * answer: no answer at all (offline), asked to wait, or the server's own
 * failure (which the server reports itself). A refusal or an answer of the
 * wrong shape is a bug and stays one.
 */
export function isLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.name === 'DataLoadFailed') return true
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
 * the old lists' failure and the network's (no answer, asked to wait) are
 * nobody's bug, and a 5xx in the API's own error shape was reported by the
 * API (`apps/api/src/observe.ts`, `reportFailure`). A 5xx in any other shape
 * never reached the API's code (the platform's 502 or 504, a function that
 * did not start): only the web can tell of it, so it is still reported.
 */
export function toldElsewhere(error: unknown): boolean {
  if (!isLoadFailure(error) || !(error instanceof Error)) return false
  return error.name === 'DataLoadFailed' || Reflect.get(error, 'code') !== 'contract'
}
