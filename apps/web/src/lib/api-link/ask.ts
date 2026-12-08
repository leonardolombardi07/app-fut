import { randomUUID } from 'node:crypto'
import {
  queryOutput,
  requestIdHeader,
  type QueryInput,
  type QueryName,
  type QueryResult,
} from '@repo/domain'
import { getRequest, getRequestIP, setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { apiUrl, linkHeaders } from './forward'

/*
 * The web app's server asking the API itself, while it renders a page: a
 * named query, as the visitor (their cookie goes along), straight to the
 * API's address, not through the web app's own forward. Server code only,
 * imported on demand.
 */

/** The API could not be reached, or did not answer in time: the page fails rather than hangs. */
export class ApiUnreachable extends Error {
  constructor(reason: string) {
    super(`The API did not answer: ${reason}`)
    this.name = 'ApiUnreachable'
  }
}

/** How long a page waits for the API before it gives up. */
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

export type Asked<Name extends QueryName> =
  | { kind: 'answered'; result: QueryResult<Name> }
  /** The API answered, and not with a result: not found, refused, limited, or down. */
  | { kind: 'refused'; status: number }

/** A named query as the visitor whose page is being rendered. Throws `ApiUnreachable`. */
export async function askQuery<Name extends QueryName>(
  name: Name,
  input: QueryInput<Name>,
): Promise<Asked<Name>> {
  const base = apiUrl()
  if (base === null) throw new ApiUnreachable('no API_URL')
  const request = getRequest()
  const headers = linkHeaders(request, getRequestIP())
  headers.set(requestIdHeader, renderIdOf(request))
  headers.set('accept', 'application/json')
  const url = new URL(`/api/v1/queries/${name}`, base)
  url.searchParams.set('input', JSON.stringify(input))
  let response: Response
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(answerWithin) })
  } catch (error) {
    throw new ApiUnreachable(error instanceof Error ? error.name : 'fetch failed')
  }
  if (!response.ok) {
    await response.body?.cancel()
    return { kind: 'refused', status: response.status }
  }
  const body = z.object({ result: queryOutput(name) }).parse(await response.json())
  return { kind: 'answered', result: body.result }
}
