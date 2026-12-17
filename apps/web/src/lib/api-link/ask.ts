import { randomUUID } from 'node:crypto'
import {
  queryOutput,
  requestIdHeader,
  type QueryInput,
  type PageQueryName,
  type QueryName,
  type QueryResult,
} from '@repo/domain'
import { pageQueryHeader } from '@repo/domain/wire'
import { getRequest, getRequestIP, setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { apiUrl, linkHeaders } from './forward'
import { logLine, reasonOf } from './log'

/*
 * The web app's server asking the API itself, while it renders a page: a
 * named query, as the visitor (their cookie goes along), straight to the
 * API's address, not through the web app's own forward. Server code only,
 * imported on demand.
 *
 * Marked as a page's query (`pageQueryHeader`): the API counts these on a
 * budget of their own, since a chat app's crawler renders many pages from
 * few addresses and would otherwise use up the anonymous one.
 */

/** What of the page's request goes along: who is asking, and the trace. Not ranges or validators. */
const passed: ReadonlySet<string> = new Set(['cookie', 'traceparent', 'user-agent'])
/** The same for an answer everyone is given: nothing that says who asks. */
const passedForAnyone: ReadonlySet<string> = new Set(['traceparent', 'user-agent'])

/**
 * Whose answer is asked for: the visitor's own (the page they are served), or
 * the one a signed-out stranger gets, for what is kept and handed to everyone
 * alike (a share picture).
 */
export type AskAs = 'visitor' | 'anyone'

/** The API could not be reached, or did not answer in time: the page fails rather than hangs. */
export class ApiUnreachable extends Error {
  constructor(reason: string) {
    super(`The API did not answer: ${reason}`)
    this.name = 'ApiUnreachable'
  }
}

/** How long a page waits for the API before it gives up, unless its caller says less. */
const answerWithin = 8000

/** One id per page rendered, on every call it makes and on the page itself, to find them together. */
const renderIds = new WeakMap<Request, string>()

function renderIdOf(request: Request): string {
  let id = renderIds.get(request)
  if (id === undefined) {
    id = randomUUID()
    renderIds.set(request, id)
    setResponseHeader(requestIdHeader, id)
  }
  return id
}

/** What a route answers itself when the API cannot be reached: 503, with the id its line in the log has. */
export function unreachableResponse(): Response {
  return new Response(null, {
    status: 503,
    headers: { 'cache-control': 'no-store', [requestIdHeader]: renderIdOf(getRequest()) },
  })
}

export type Asked<Name extends QueryName> =
  | { kind: 'answered'; result: QueryResult<Name> }
  /**
   * The API answered, and not with a result: not found, refused, limited, or
   * down; or with one this build cannot read (a newer API, `unreadable`).
   */
  | { kind: 'refused'; status: number }

/** The status an answer this build cannot read is given: never one a caller reads as "not found". */
const unreadable = 502

/**
 * A named query as the visitor whose page is being rendered, or as no one.
 * Throws `ApiUnreachable`, also when no answer came within `within` ms.
 */
export async function askQuery<Name extends PageQueryName>(
  name: Name,
  input: QueryInput<Name>,
  as: AskAs = 'visitor',
  within: number = answerWithin,
): Promise<Asked<Name>> {
  const base = apiUrl()
  if (base === null) throw new ApiUnreachable('no API_URL')
  const request = getRequest()
  const headers = linkHeaders(request, getRequestIP(), as === 'anyone' ? passedForAnyone : passed)
  const requestId = renderIdOf(request)
  headers.set(requestIdHeader, requestId)
  headers.set(pageQueryHeader, '1')
  headers.set('accept', 'application/json')
  const url = new URL(`/api/v1/queries/${name}`, base)
  url.searchParams.set('input', JSON.stringify(input))
  let response: Response
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(within) })
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'fetch failed'
    logLine({
      level: 'error',
      event: 'ask.unreachable',
      query: name,
      path: new URL(request.url).pathname,
      requestId,
      reason: reasonOf(error),
    })
    throw new ApiUnreachable(reason)
  }
  if (!response.ok) {
    await response.body?.cancel()
    return { kind: 'refused', status: response.status }
  }
  /* Under version skew the API may answer in a shape this build does not know: the generic page, said. */
  function cannotRead(reason: string): Asked<Name> {
    logLine({
      level: 'error',
      event: 'ask.unreadable',
      query: name,
      path: new URL(request.url).pathname,
      requestId,
      reason,
    })
    return { kind: 'refused', status: unreadable }
  }
  let body: unknown
  try {
    body = await response.json()
  } catch (error) {
    return cannotRead(reasonOf(error))
  }
  const read = z.object({ result: queryOutput(name) }).safeParse(body)
  if (!read.success) return cannotRead(read.error.message.slice(0, 300))
  return { kind: 'answered', result: read.data.result }
}
