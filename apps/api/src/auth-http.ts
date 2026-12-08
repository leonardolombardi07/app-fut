import { auth } from './auth'
import { currentRequest, note } from './context'
import { emailWay } from './email'
import { recordEvent } from './events'
import { Behind, ensureNotBehind } from './migrations'
import { observe } from './observe'
import { guardOauth, handedOn } from './oauth-http'
import { NotConfigured, database } from './sql'

/*
 * `/api/auth/**`: Better Auth's own routes, observed like the rest of the
 * API. What a sign-in leaves behind is one line per request and one kept
 * event per step (asked, succeeded, failed), with the request id, the way in
 * and, once known, the player id. Never the address, a token or a body: the
 * line holds the route as a pattern, and nothing here reads the query.
 */

const noStore = { 'cache-control': 'no-store' }

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...noStore },
  })
}

export type Step = { signIn: 'asked' | 'succeeded' | 'failed'; provider: string; reason?: string }

/** Which step of a sign-in a request was, read from its path and its answer alone. */
function stepOf(
  method: string,
  path: string,
  response: Response,
  asked: string | undefined,
): Step | null {
  const { status } = response
  function failed(provider: string, reason: string): Step {
    return { signIn: 'failed', provider, reason }
  }
  if (path === 'sign-in/magic-link' && method === 'POST') {
    if (status === 429) return failed('email', 'limited')
    return status < 300 ? { signIn: 'asked', provider: 'email' } : failed('email', 'refused')
  }
  if (path === 'sign-in/social' && method === 'POST') {
    const provider = asked ?? 'unknown'
    if (status === 429) return failed(provider, 'limited')
    return status < 300 ? { signIn: 'asked', provider } : failed(provider, 'refused')
  }
  const callback = /^callback\/([a-z][a-z0-9-]{1,30})$/.exec(path)
  if (callback) return returnStep(callback[1] ?? 'unknown', response)
  return null
}

/** A provider's return, or an emailed link spent: where Better Auth sends the browser says how it went. */
export function returnStep(provider: string, response: Response): Step {
  const { status } = response
  if (status === 429) return { signIn: 'failed', provider, reason: 'limited' }
  const location = response.headers.get('location')
  if (status < 300 || status >= 400 || location === null) {
    return { signIn: 'failed', provider, reason: 'refused' }
  }
  /* Better Auth's own code for what went wrong, a fixed word: `INVALID_TOKEN`, `account_not_linked`. */
  const error = new URL(location, 'http://local').searchParams.get('error')
  if (error !== null) {
    return { signIn: 'failed', provider, reason: error.slice(0, 60).replace(/[^\w-]/g, '_') }
  }
  return { signIn: 'succeeded', provider }
}

/**
 * What a social sign-in asks for: the provider, when it is one of the shape
 * ids have, and whether it brings an ID token of its own (a way in that
 * answers the session's token in the body, which nothing here uses).
 */
async function socialAsked(copy: Request): Promise<{ provider?: string; idToken: boolean }> {
  try {
    const body: unknown = await copy.json()
    if (typeof body !== 'object' || body === null) return { idToken: false }
    const provider = 'provider' in body ? body.provider : undefined
    return {
      ...(typeof provider === 'string' && /^[a-z][a-z0-9-]{1,30}$/.test(provider)
        ? { provider }
        : {}),
      idToken: 'idToken' in body && body.idToken !== undefined,
    }
  } catch {
    return { idToken: false }
  }
}

/** One kept event per sign-in step, and the step on the request's line. */
export async function recordStep(step: Step, status: number): Promise<void> {
  const context = currentRequest()
  /* The hook in `auth.ts` has named the player by now, if a session was made. */
  const refusal = context?.facts.refusal
  const signIn = context?.facts.signIn ?? step.signIn
  note({
    signIn,
    provider: step.provider,
    ...(signIn === 'failed' ? { outcome: 'unauthenticated' as const } : {}),
  })
  await recordEvent({
    kind: 'signIn',
    requestId: context?.requestId ?? null,
    traceId: context?.traceId ?? null,
    actor: context?.facts.actor ?? null,
    clientId: context?.clientId ?? null,
    route: context?.route ?? null,
    command: null,
    commandId: null,
    status,
    code: signIn,
    message: step.reason ?? refusal ?? null,
    detail: { provider: step.provider },
  })
}

async function answer(request: Request): Promise<Response> {
  const instance = auth()
  if (instance === null) {
    note({ outcome: 'noSignIn' })
    return json(503, { error: { code: 'noSignIn' } })
  }
  const path = new URL(request.url).pathname.replace(/^\/api\/auth\//, '')
  if (path === 'sign-in/magic-link' && emailWay() === null) {
    /* Refused, not answered as if a message had gone: nothing can be sent from here. */
    note({ outcome: 'noSignIn', signIn: 'failed', provider: 'email' })
    return json(503, { error: { code: 'noEmail' } })
  }
  /* A provider's id is no secret: read from a copy, before Better Auth reads the body. */
  const social =
    path === 'sign-in/social' && request.method === 'POST'
      ? await socialAsked(request.clone())
      : undefined
  if (social?.idToken === true) {
    note({ outcome: 'invalid' })
    return json(400, { error: { code: 'invalid' } })
  }
  /* OAuth for agents: limits, and who may consent, before the provider sees it (`oauth-http.ts`). */
  const guarded = await guardOauth(request, path)
  if (guarded !== undefined) return guarded
  const response = await instance.handler(handedOn(request, path))
  const step = stepOf(request.method, path, response, social?.provider)
  if (step !== null) await recordStep(step, response.status)
  return response
}

/** Never throws: what goes wrong is answered as a failure and written down. */
export function handleAuth(request: Request): Promise<Response> {
  return observe(request, async () => {
    try {
      database()
      await ensureNotBehind()
      return await answer(request)
    } catch (error) {
      if (error instanceof Behind) {
        note({ outcome: 'behind' })
        return json(503, { error: { code: 'behind' } })
      }
      if (error instanceof NotConfigured) {
        note({ outcome: 'unavailable' })
        return json(503, { error: { code: 'unavailable' } })
      }
      note({ error })
      return json(500, { failed: true })
    }
  })
}
