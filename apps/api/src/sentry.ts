import { SDK_VERSION, Scope, createStackParser, createTransport } from '@sentry/core'
import type { ErrorEvent } from '@sentry/core'
import { ServerRuntimeClient, nodeStackLineParser } from '@sentry/core/server'
import type { Failure } from './report'

/*
 * Loaded by `report.ts` only when something failed and `SENTRY_DSN` is set.
 * A bare client of `@sentry/core`: no integrations, so nothing is patched,
 * no tracing, no logs, no breadcrumbs, and nothing of the request but what
 * `Failure` names. An event carries the error's name, message and stack, the
 * route as a pattern, the status, the outcome, the request id (which finds
 * the request's line in our own logs), the commit, and of the person only
 * the account's id (`auth_user.id`) as `user.id`: no name, email or address.
 */

/** How long a send may take before it is given up: it never holds a request. */
const sendTimeout = 5000

/** A link's query and fragment, and an email address: they may hold a secret or a person. */
function scrub(text: string): string {
  return (
    text
      .replace(/(https?:\/\/[^\s"'<>?#]*|\/[\w\-./~%$]*)[?#][^\s"'<>]*/g, '$1')
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '{email}')
      /* A phone number, a document's number, an address: any long run of digits. */
      .replace(/\+?\d[\d\s().-]{6,}\d/g, '{number}')
      .slice(0, 1000)
  )
}

/** What leaves the server: only the fields named here survive. */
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
  'fingerprint',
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
      delete frame.vars
      delete frame.pre_context
      delete frame.context_line
      delete frame.post_context
    }
  }
  return event
}

let client: ServerRuntimeClient | undefined

function start(dsn: string, failure: Failure): ServerRuntimeClient {
  const made = new ServerRuntimeClient({
    dsn,
    release: failure.commit,
    environment: failure.environment,
    platform: 'node',
    runtime: { name: 'node', version: process.version },
    integrations: [],
    stackParser: createStackParser(nodeStackLineParser()),
    transport: (options) =>
      createTransport(options, async (request) => {
        const answer = await fetch(options.url, {
          method: 'POST',
          body: request.body,
          ...(options.headers === undefined ? {} : { headers: options.headers }),
          signal: AbortSignal.timeout(sendTimeout),
        })
        return {
          statusCode: answer.status,
          headers: {
            'x-sentry-rate-limits': answer.headers.get('x-sentry-rate-limits'),
            'retry-after': answer.headers.get('retry-after'),
          },
        }
      }),
    sendClientReports: false,
    /* A 5xx without a throw has no stack worth sending: only Sentry's own frames. */
    attachStacktrace: false,
    maxBreadcrumbs: 0,
    sendDefaultPii: false,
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
        name: 'sentry.javascript.node',
        version: SDK_VERSION,
        settings: { infer_ip: 'never' },
      },
    },
    beforeSend: shape,
  })
  made.init()
  return made
}

/** Resolves once sent or given up; never rejects. */
export async function send(dsn: string, failure: Failure): Promise<void> {
  try {
    client ??= start(dsn, failure)
    const scope = new Scope()
    scope.setClient(client)
    scope.setTags({
      requestId: failure.requestId,
      method: failure.method,
      route: failure.route,
      status: String(failure.status),
      outcome: failure.outcome,
      ...(failure.region === undefined ? {} : { region: failure.region }),
      ...(failure.deployment === undefined ? {} : { deployment: failure.deployment }),
    })
    if (failure.account !== undefined) scope.setUser({ id: failure.account })
    if (failure.error === undefined) {
      /* A 5xx answered without a throw (the store did not answer): one issue per route and outcome. */
      scope.setFingerprint(['answer', failure.route, String(failure.status), failure.outcome])
      scope.captureMessage(
        `${failure.method} ${failure.route} answered ${String(failure.status)} (${failure.outcome})`,
        'error',
      )
    } else {
      const error = new Error(failure.error.message)
      error.name = failure.error.name
      error.stack = failure.error.stack ?? `${failure.error.name}: ${failure.error.message}`
      scope.captureException(error)
    }
    await client.flush(sendTimeout)
  } catch {
    /* Reporting must never become the failure. */
  }
}
