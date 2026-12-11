import {
  BrowserClient,
  Scope,
  SDK_VERSION,
  defaultStackParser,
  linkedErrorsIntegration,
  makeFetchTransport,
  type ErrorEvent,
} from '@sentry/browser'
import { buildCommit } from '@/lib/build'

/*
 * Errors to Sentry, loaded by `reporter.ts` only in a production build on the
 * real API with `VITE_SENTRY_DSN` set, and only once something failed. A bare
 * client: no global handlers (the listeners in `index.ts` hand errors over),
 * no breadcrumbs, no session, no tracing, no replay. An event carries the
 * error, the build's commit, the route as a pattern, a few ids that join it
 * to our own logs, and of the person only the account's id (`user.id`);
 * never an address, a name, an email or anything a person typed.
 */

export type Failure = {
  error: unknown
  source: 'error' | 'rejection' | 'boundary'
  route: string | null
  lastRequestId: string | null
  clientId: string
}

/** A link's query and fragment, and an invite's code in a path: they may hold a secret. */
function scrub(text: string): string {
  return (
    text
      .replace(/(https?:\/\/[^\s"'<>?#]*|\/[\w\-./~%$]*)[?#][^\s"'<>]*/g, '$1')
      .replace(/\/i\/[^\s/"'<>?#]+/g, '/i/{inviteId}')
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '{email}')
      /* A phone number, a document's number, an address: any long run of digits. */
      .replace(/\+?\d[\d\s().-]{6,}\d/g, '{number}')
      .slice(0, 1000)
  )
}

/** A frame in one of the build's scripts keeps its file; one in the page itself (an inline script) is the page's address, so it does not. */
function scriptOf(filename: string): string {
  return /\/assets\/[^/]+\.js/.test(filename) ? scrub(filename) : '{page}'
}

/** What leaves the browser: only the fields named here survive (no `request`, `breadcrumbs`, `contexts`, `extra`), and of `user` its `id` alone. */
const kept = new Set([
  'type',
  'event_id',
  'timestamp',
  'platform',
  'level',
  'release',
  'environment',
  'sdk',
  'tags',
  'message',
  'exception',
  'user',
])

function shape(event: ErrorEvent): ErrorEvent {
  for (const key of Object.keys(event)) {
    if (!kept.has(key)) Reflect.deleteProperty(event, key)
  }
  /* Of the person, the account's id alone: whatever else the SDK put beside it goes. */
  const id = event.user?.id
  if (typeof id === 'string' && id !== '') event.user = { id }
  else delete event.user
  if (event.message !== undefined) event.message = scrub(event.message)
  for (const exception of event.exception?.values ?? []) {
    if (exception.value !== undefined) exception.value = scrub(exception.value)
    for (const frame of exception.stacktrace?.frames ?? []) {
      if (frame.filename !== undefined) frame.filename = scriptOf(frame.filename)
      if (frame.abs_path !== undefined) frame.abs_path = scriptOf(frame.abs_path)
      delete frame.vars
      delete frame.pre_context
      delete frame.context_line
      delete frame.post_context
    }
  }
  return event
}

function environmentOf(): string {
  /* The public address is production's; anything else (a preview) says so. */
  const site: unknown = import.meta.env.VITE_SITE_URL
  try {
    if (typeof site === 'string' && site !== '' && new URL(site).host === window.location.host) {
      return 'production'
    }
  } catch {
    /* A malformed address is not production's. */
  }
  return 'preview'
}

let scope: Scope | undefined

function start(dsn: string): Scope {
  const client = new BrowserClient({
    dsn,
    release: buildCommit,
    environment: environmentOf(),
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration()],
    sendClientReports: false,
    maxBreadcrumbs: 0,
    /* Version 11's successor of `sendDefaultPii`: every category off (each defaults to on). */
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    _metadata: {
      sdk: {
        name: 'sentry.javascript.browser',
        version: SDK_VERSION,
        /* No address is kept for the person whose browser sent it. */
        settings: { infer_ip: 'never' },
      },
    },
    beforeSend: shape,
  })
  const own = new Scope()
  own.setClient(client)
  client.init()
  return own
}

/** How long the server is given to say who is signed in before the report goes without it. */
const askFor = 3000
/** An answer serves the reports of a burst; past this, it is asked again (a sign-out, another account). */
const answerLasts = 60_000

/**
 * The signed-in account's id (`auth_user.id`), asked of the server when a
 * report is made: the page itself knows only the player, and asking here
 * keeps the first script and the data layer out of it. `null` when nobody is
 * signed in, or when the answer did not come (the report goes without it).
 */
async function askAccount(): Promise<string | null> {
  try {
    const response = await fetch('/api/account/state', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(askFor),
    })
    if (!response.ok) return null
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null || !('account' in body)) return null
    const { account } = body
    if (typeof account !== 'object' || account === null || !('id' in account)) return null
    const { id } = account
    return typeof id === 'string' && /^[\w-]{1,100}$/.test(id) ? id : null
  } catch {
    return null
  }
}

let asked: { at: number; id: Promise<string | null> } | undefined

function accountId(): Promise<string | null> {
  const at = Date.now()
  if (asked === undefined || at - asked.at > answerLasts) asked = { at, id: askAccount() }
  return asked.id
}

/** Never throws: reporting must not become the error. */
export function capture(dsn: string, failure: Failure): void {
  try {
    scope ??= start(dsn)
    const own = scope
    const tags: Record<string, string> = { source: failure.source, clientId: failure.clientId }
    if (failure.route !== null) tags.route = failure.route
    if (failure.lastRequestId !== null) tags.lastRequestId = failure.lastRequestId
    void accountId().then((id) => {
      try {
        const event = own.clone()
        event.setTags(tags)
        if (id !== null) event.setUser({ id })
        event.captureException(failure.error)
      } catch {
        /* Reporting must never become the error. */
      }
    })
  } catch {
    /* Reporting must never become the error. */
  }
}
