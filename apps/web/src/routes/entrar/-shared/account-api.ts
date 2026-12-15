import { LinkOfferSummary, requestIdHeader } from '@repo/domain'
import { z } from 'zod'

/*
 * What the sign-in pages ask the server, with a plain `fetch`: Better Auth's
 * own client is not loaded, and nothing here touches the data layer. Every
 * request carries an id of its own, so a failure can be found in the logs.
 */

const Ways = z.object({
  email: z.boolean(),
  providers: z.array(z.object({ id: z.string(), name: z.string() })),
})
export type Ways = z.infer<typeof Ways>

const AccountState = z.object({
  ways: Ways,
  /* An API from before this field has open sign-up. */
  signUp: z.enum(['open', 'invite']).default('open'),
  account: z
    .object({ playerId: z.string().nullable(), name: z.string(), email: z.string() })
    .nullable(),
})
export type AccountState = z.infer<typeof AccountState>

/** What came back, or why not: a code the page has words for. */
export type Answer<Body> =
  { ok: true; body: Body } | { ok: false; status: number; code: string | undefined }

const Refusal = z.object({ error: z.object({ code: z.string() }) })

async function ask<Body>(
  path: string,
  schema: z.ZodType<Body>,
  init: RequestInit = {},
): Promise<Answer<Body>> {
  const headers = new Headers(init.headers)
  headers.set(requestIdHeader, crypto.randomUUID())
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch {
    return { ok: false, status: 0, code: undefined }
  }
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = undefined
  }
  if (response.ok) {
    const parsed = schema.safeParse(body)
    return parsed.success
      ? { ok: true, body: parsed.data }
      : { ok: false, status: response.status, code: undefined }
  }
  const refusal = Refusal.safeParse(body)
  return {
    ok: false,
    status: response.status,
    code: refusal.success ? refusal.data.error.code : undefined,
  }
}

export function accountState(): Promise<Answer<AccountState>> {
  return ask('/api/account/state', AccountState)
}

/**
 * Spend an emailed link: the server signs this browser in and says where to
 * go. A `POST` from this page only; nobody else can spend a link for it.
 */
export function verifyLink(token: string): Promise<Answer<{ next: string }>> {
  return ask('/api/account/verify', z.object({ next: z.string() }), {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

/** Ask for a link by email. The answer is the same whether or not the address has an account. */
export function askForLink(email: string): Promise<Answer<unknown>> {
  return ask('/api/auth/sign-in/magic-link', z.unknown(), {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

/** Where a provider's sign-in starts: the page goes there next. */
export function providerStart(provider: string): Promise<Answer<{ url: string }>> {
  return ask('/api/auth/sign-in/social', z.object({ url: z.string() }), {
    method: 'POST',
    body: JSON.stringify({
      provider,
      callbackURL: '/entrar/pronto',
      newUserCallbackURL: '/entrar/pronto',
      errorCallbackURL: '/entrar?erro=conta',
      disableRedirect: true,
    }),
  })
}

const Bound = z.object({ playerId: z.string(), next: z.string() })

export function createProfile(input: {
  firstName: string
  lastName?: string
  /** `YYYY-MM-DD`. */
  birthDate: string
}): Promise<Answer<z.infer<typeof Bound>>> {
  return ask('/api/account/profile', Bound, { method: 'POST', body: JSON.stringify(input) })
}

const ClaimPreview = z.discriminatedUnion('state', [
  z.object({ state: z.literal('yours') }),
  z.object({
    state: z.literal('open'),
    firstName: z.string(),
    lastName: z.string().nullable(),
    nickname: z.string().nullable(),
    /*
     * What comes with the profile in its group, served by the API (owner's
     * decision 4, 2026-12-12): the group, its name for them, the days and the
     * balance. Absent from an API from before it.
     */
    offer: LinkOfferSummary.nullable().optional(),
  }),
])
export type ClaimPreview = z.infer<typeof ClaimPreview>

export function previewClaim(token: string): Promise<Answer<ClaimPreview>> {
  return ask('/api/account/claim', ClaimPreview, {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export function takeClaim(token: string): Promise<Answer<z.infer<typeof Bound>>> {
  return ask('/api/account/claim', Bound, { method: 'PUT', body: JSON.stringify({ token }) })
}

const ErasureState = z.object({
  /** Whether the app takes the request; off, it is asked by writing to the privacy contact. */
  offered: z.boolean(),
  /** Whether this session signed in within the last ten minutes: only then may it ask. */
  fresh: z.boolean(),
  /** The day it would run from, asked now (or the one it waits for). */
  dueAt: z.string(),
  waiting: z.boolean(),
  /** Groups only they organize: handed over or deleted first. */
  alone: z.array(z.object({ groupId: z.string(), groupName: z.string() })),
  /** What stays in each group: its name for them, the days and the balance. */
  stays: z.array(LinkOfferSummary),
})
export type ErasureState = z.infer<typeof ErasureState>

/** What the erasure page shows before asking (C27.14). */
export function erasureState(): Promise<Answer<ErasureState>> {
  return ask('/api/account/erasure', ErasureState)
}

/** Ask to be erased: the answer signs this browser out, and every other one. */
export function askErasure(): Promise<Answer<{ dueAt: string }>> {
  return ask('/api/account/erasure', z.object({ dueAt: z.string() }), { method: 'POST' })
}

const DeviceSession = z.object({
  id: z.string(),
  current: z.boolean(),
  startedAt: z.string(),
  browser: z.string().nullable(),
  system: z.string().nullable(),
})
export type DeviceSession = z.infer<typeof DeviceSession>

export function listSessions(): Promise<Answer<{ sessions: DeviceSession[] }>> {
  return ask('/api/account/sessions', z.object({ sessions: z.array(DeviceSession) }))
}

/** End one session by id, or `others` for every one but this. */
export function endSessions(id: string): Promise<Answer<{ ended: number }>> {
  return ask(`/api/account/sessions/${encodeURIComponent(id)}`, z.object({ ended: z.number() }), {
    method: 'DELETE',
  })
}

/**
 * Everything the app keeps about the person, as one file the browser saves
 * (`GET /api/account/data`, C29.5). Fetched, not navigated to, so a refusal
 * stays on this page instead of opening as a file.
 */
export async function downloadOwnData(): Promise<
  { ok: true } | { ok: false; why: 'limited' | 'failed' }
> {
  let response: Response
  try {
    response = await fetch('/api/account/data', {
      headers: { [requestIdHeader]: crypto.randomUUID() },
      credentials: 'same-origin',
    })
  } catch {
    return { ok: false, why: 'failed' }
  }
  if (response.status === 429) return { ok: false, why: 'limited' }
  if (!response.ok) return { ok: false, why: 'failed' }
  let file: Blob
  try {
    file = await response.blob()
  } catch {
    return { ok: false, why: 'failed' }
  }
  const named = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1]
  const address = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = address
  link.download = named ?? 'meus-dados.json'
  document.body.append(link)
  link.click()
  link.remove()
  /* Kept a moment: some browsers read the address after the click returns. */
  window.setTimeout(() => {
    URL.revokeObjectURL(address)
  }, 60_000)
  return { ok: true }
}

/**
 * Go somewhere with a full page load: the cookies a sign-in set must be read
 * again by the app. Only a path of this site.
 */
export function goTo(path: string): void {
  window.location.assign(path.startsWith('/') && !path.startsWith('//') ? path : '/app')
}

const ConnectedAgent = z.object({
  id: z.string(),
  name: z.string(),
  verifiedHost: z.string().nullable(),
  returnHost: z.string().nullable(),
  scopes: z.array(z.string()),
  since: z.string().nullable(),
  lastTokenAt: z.string().nullable(),
})
export type ConnectedAgent = z.infer<typeof ConnectedAgent>

/** The assistants this account allowed to act for it (OAuth grants). */
export function listAgents(): Promise<Answer<{ agents: ConnectedAgent[] }>> {
  return ask('/api/account/agents', z.object({ agents: z.array(ConnectedAgent) }))
}

/** Take a grant back: the assistant's tokens stop working at once. */
export function revokeAgent(id: string): Promise<Answer<{ revoked: boolean }>> {
  return ask(`/api/account/agents/${encodeURIComponent(id)}`, z.object({ revoked: z.boolean() }), {
    method: 'DELETE',
  })
}

const AgentRequest = z.object({
  name: z.string(),
  verifiedHost: z.string().nullable(),
  returnHost: z.string(),
  refusal: z.enum(['signedOut', 'noPlayer', 'minor']).nullable(),
  /* What this account already let the client do; an older API leaves it out. */
  granted: z.array(z.string()).default([]),
})
export type AgentRequest = z.infer<typeof AgentRequest>

/** Who an assistant's connection request comes from, for the consent page (`/conectar`). */
export function agentRequest(clientId: string, redirectUri: string): Promise<Answer<AgentRequest>> {
  const query = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri })
  return ask(`/api/account/agent-request?${query.toString()}`, AgentRequest)
}

/**
 * The person's answer to a connection request: the provider checks the
 * signed request (`query`, as it came to the page) and says where to send
 * the browser, back to the assistant.
 */
export function answerAgent(input: {
  accept: boolean
  scope: string | undefined
  query: string
}): Promise<Answer<{ url: string }>> {
  return ask('/api/auth/oauth2/consent', z.object({ url: z.string() }), {
    method: 'POST',
    body: JSON.stringify({
      accept: input.accept,
      ...(input.scope === undefined ? {} : { scope: input.scope }),
      oauth_query: input.query,
    }),
  })
}
