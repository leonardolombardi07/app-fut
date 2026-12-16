import { ApiRequestError } from '@repo/api-client'
import { knownReason } from '@repo/domain'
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
  /* An hour's budget (looking people up by code) can be far longer than "a minute": say when. */
  const openAt =
    error.code === 'limited' && error.retryAfter !== undefined
      ? Date.now() + error.retryAfter * 1000
      : undefined
  showFailure(error.code, reference, openAt, knownReason(error.reason))
}
