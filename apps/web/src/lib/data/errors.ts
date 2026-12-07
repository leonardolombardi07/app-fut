import { ApiRequestError } from '@repo/api-client'
import { showFailure } from './toast-store'

/*
 * The one place a refused or failed command is reported. Commands never throw
 * into event handlers: they report here and resolve, and the shell shows it.
 */

/** How much of a request id a person reads out: enough to find it, short enough to say. */
const codeLength = 8

export function reportFailure(error: unknown): void {
  if (!(error instanceof ApiRequestError)) {
    showFailure('unknown')
    return
  }
  const reference = error.requestId?.slice(0, codeLength)
  if (error.requestId !== undefined) {
    /* For whoever looks into it: `backend.mjs find <code>` starts from here. */
    console.error(`Request ${error.requestId} failed: ${error.code}`)
  }
  showFailure(error.code, reference)
}
