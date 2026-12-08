import { ApiRequestError } from '@repo/api-client'
import { showFailure } from './toast-store'

// Commands never throw into event handlers: they report here and resolve.

/** How much of a request id a person reads out: enough to find it, short enough to say. */
const codeLength = 8

export function reportFailure(error: unknown): void {
  if (!(error instanceof ApiRequestError)) {
    showFailure('unknown')
    return
  }
  const reference = error.requestId?.slice(0, codeLength)
  if (error.requestId !== undefined) {
    /* `backend.mjs find <code>` starts from here. */
    console.error(`Request ${error.requestId} failed: ${error.code}`)
  }
  showFailure(error.code, reference)
}
