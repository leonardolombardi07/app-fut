import { randomBytes, randomUUID } from 'node:crypto'
import { commands, queries, requestIdHeader, resources } from '@repo/domain'
import { clientHeader } from '@repo/domain/wire'
import {
  describeError,
  elapsed,
  requests,
  writeLine,
  type Caller,
  type RequestContext,
} from './context'
import { deployment } from './build'
import { recordEvent } from './events'
import { reportFailure } from './report'

/*
 * Every request to the server's own routes goes through `observe`. Its stdout
 * line never holds a body, a cookie, a token, a URL as it was asked for, a
 * name, or anything else a person typed.
 */

/** A request or client id the caller sent, if it is a sane one: short, and nothing that could break a log line. */
function saneId(value: string | null): string | undefined {
  return value !== null && /^[A-Za-z0-9][\w.:-]{7,99}$/.test(value) ? value : undefined
}

/** The trace id of a W3C `traceparent`, so a tracing vendor's spans line up with these lines. */
function traceOf(value: string | null): string | undefined {
  const [, traceId] =
    /^[0-9a-f]{2}-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/.exec(value ?? '') ?? []
  return traceId === undefined || /^0+$/.test(traceId) ? undefined : traceId
}

const adminActions = new Set([
  'setup',
  'people',
  'links',
  'export',
  'import',
  'file',
  'commands',
  'events',
  'upgrades',
  'epoch',
  'replay',
  'seed',
])
const fileKinds = new Set(['files', 'photos', 'media'])
const accountActions = new Set([
  'state',
  'profile',
  'claim-links',
  'claim',
  'sessions',
  'verify',
  'sign-out',
  'landing',
  'agents',
  'agent-request',
  'agent-sign-in',
])
/** Better Auth's paths that are in use here; a provider's id is not a secret, but it is not a route. */
const authPaths = new Set([
  'sign-in/magic-link',
  'magic-link/verify',
  'sign-in/social',
  'get-session',
  'sign-out',
  'error',
  'oauth2/authorize',
  'oauth2/token',
  'oauth2/register',
  'oauth2/revoke',
  'oauth2/consent',
  '.well-known/oauth-authorization-server',
])

function authPattern(rest: readonly string[]): string {
  const path = rest.join('/')
  if (authPaths.has(path)) return `/api/auth/${path}`
  return rest[0] === 'callback' && rest.length === 2
    ? '/api/auth/callback/{provider}'
    : '/api/auth/:other'
}

/**
 * A path as a pattern: only known shapes, every id and token replaced by a
 * placeholder, anything else `:other`. A raw path never reaches a log; above
 * all not one that carries a secret.
 */
export function routePattern(pathname: string): string {
  const parts = pathname.split('/').filter((part) => part !== '')
  const [first, second, third, fourth] = parts
  if (first === 'api' && second === 'v1') {
    if (third === 'commands' && parts.length === 4) {
      return `/api/v1/commands/${fourth !== undefined && fourth in commands ? fourth : ':other'}`
    }
    if (third === 'queries' && parts.length === 4) {
      return `/api/v1/queries/${fourth !== undefined && fourth in queries ? fourth : ':other'}`
    }
    if (third !== undefined && fileKinds.has(third) && parts.length === 4) {
      return `/api/v1/${third}/{id}`
    }
    if (parts.length === 3 && third !== undefined) {
      if (
        third === 'changes' ||
        third === 'telemetry' ||
        third === 'subjects' ||
        third === 'signals' ||
        third in resources
      )
        return `/api/v1/${third}`
    }
    return '/api/v1/:other'
  }
  if (first === 'api' && second === 'admin') {
    return `/api/admin/${third !== undefined && parts.length === 3 && adminActions.has(third) ? third : ':other'}`
  }
  if (first === 'api' && second === 'health' && parts.length === 2) return '/api/health'
  if (first === 'api' && second === 'auth') return authPattern(parts.slice(2))
  if (first === 'api' && second === 'account') {
    const known = parts.length === 3 && third !== undefined && accountActions.has(third)
    if (known) return `/api/account/${third}`
    if (third === 'sessions' && parts.length === 4) return '/api/account/sessions/{id}'
    return third === 'agents' && parts.length === 4
      ? '/api/account/agents/{id}'
      : '/api/account/:other'
  }
  if (first === 'api' && second === 'mcp' && parts.length === 2) return '/api/mcp'
  if (first === 'api' && second === 'signals') {
    if (third === 'jwks' && parts.length === 3) return '/api/signals/jwks'
    if (third === '.well-known' && fourth === 'openid-configuration' && parts.length === 4) {
      return '/api/signals/.well-known/openid-configuration'
    }
    return '/api/signals/:other'
  }
  if (
    first === '.well-known' &&
    (second === 'oauth-protected-resource' || second === 'oauth-authorization-server')
  ) {
    return `/.well-known/${second}`
  }
  return ':other'
}

function levelOf(status: number): 'info' | 'warn' | 'error' {
  if (status >= 500) return 'error'
  return status >= 400 ? 'warn' : 'info'
}

/** `Server-Timing`, which the browser's network panel shows beside the request. */
function serverTiming(context: RequestContext, total: number): string {
  const parts = [
    `total;dur=${String(total)}`,
    `db;dur=${String(Math.round(context.db.ms))};desc="${String(context.db.queries)} queries"`,
  ]
  if (context.lockWaitMs > 0) parts.push(`lock;dur=${String(Math.round(context.lockWaitMs))}`)
  if (context.poolWaitMs >= 1) parts.push(`pool;dur=${String(Math.round(context.poolWaitMs))}`)
  if (context.cacheWaitMs >= 1) parts.push(`cache;dur=${String(Math.round(context.cacheWaitMs))}`)
  return parts.join(', ')
}

/** Keep in `store_events` what someone may come asking about later. */
async function keepIfFailed(context: RequestContext, status: number): Promise<void> {
  const { facts } = context
  /* Not kept while the store is absent or behind: the table to keep it in may not be there. */
  const failed =
    (status >= 500 || facts.outcome === 'error' || facts.outcome === 'outdated') &&
    facts.outcome !== 'unavailable' &&
    facts.outcome !== 'behind'
  /* Below 300 too: an MCP tool's refusal is a 200 carrying `isError`. */
  const refused =
    status < 500 && facts.durable === true && facts.outcome !== undefined && facts.outcome !== 'ok'
  if (!failed && !refused) return
  const error = facts.error === undefined ? undefined : describeError(facts.error)
  await recordEvent({
    kind: failed ? 'error' : 'refused',
    requestId: context.requestId,
    traceId: context.traceId,
    actor: facts.actor ?? null,
    clientId: context.clientId,
    route: context.route,
    command: facts.command ?? null,
    commandId: facts.commandId ?? null,
    status,
    code: facts.outcome ?? (failed ? 'error' : null),
    message: error === undefined ? (facts.refusal ?? null) : `${error.name}: ${error.message}`,
    detail: error?.stack === undefined ? undefined : { stack: error.stack },
  })
}

/** Never throws: what `handle` throws is answered as a 500 and written down. */
export async function observe(
  request: Request,
  handle: () => Promise<Response>,
  /** Who the caller is when that is known before `handle` runs. */
  caller?: Caller,
): Promise<Response> {
  const vercelId = request.headers.get('x-vercel-id')
  const context: RequestContext = {
    requestId: saneId(request.headers.get(requestIdHeader)) ?? randomUUID(),
    traceId: traceOf(request.headers.get('traceparent')) ?? randomBytes(16).toString('hex'),
    spanId: randomBytes(8).toString('hex'),
    started: performance.now(),
    at: new Date(),
    method: request.method,
    route: routePattern(new URL(request.url).pathname),
    clientId: saneId(request.headers.get(clientHeader)) ?? null,
    facts: caller === undefined ? {} : { caller },
    db: { queries: 0, ms: 0 },
    lockWaitMs: 0,
    poolWaitMs: 0,
    cacheWaitMs: 0,
  }
  return await requests.run(context, async () => {
    let response: Response
    try {
      response = await handle()
    } catch (error) {
      context.facts.error = error
      response = new Response(JSON.stringify({ failed: true }), {
        status: 500,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      })
    }
    const { status } = response
    await keepIfFailed(context, status)
    const { facts } = context
    /*
     * To Sentry: a server failure, never a refusal (4xx is normal). Not a
     * failure either: `behind`, the window between "migrate" and "deploy" of a
     * release, and `noSignIn`, a way in this deployment does not offer.
     */
    const failed = status >= 500 || facts.outcome === 'error'
    if (failed && facts.outcome !== 'behind' && facts.outcome !== 'noSignIn') {
      reportFailure({
        requestId: context.requestId,
        method: context.method,
        route: context.route,
        status,
        outcome: facts.outcome ?? 'error',
        error: facts.error === undefined ? undefined : describeError(facts.error),
        account: facts.account,
      })
    }
    const total = elapsed(context)
    writeLine({
      /* A failure answered inside a 200 (an MCP tool's) is still a failure. */
      level: facts.outcome === 'error' ? 'error' : levelOf(status),
      event: 'http.request',
      requestId: context.requestId,
      traceId: context.traceId,
      spanId: context.spanId,
      method: context.method,
      route: context.route,
      status,
      durationMs: total,
      outcome: facts.outcome ?? (status >= 500 ? 'error' : status < 400 ? 'ok' : undefined),
      caller: facts.caller,
      channel: facts.channel,
      client: facts.client,
      actor: facts.actor ?? undefined,
      clientId: context.clientId ?? undefined,
      command: facts.command,
      commandId: facts.commandId,
      signIn: facts.signIn,
      provider: facts.provider,
      query: facts.query,
      tool: facts.tool,
      dryRun: facts.dryRun,
      changeSeq: facts.changeSeq,
      rowsChanged: facts.rowsChanged,
      dbMs: Math.round(context.db.ms),
      dbQueries: context.db.queries,
      lockWaitMs: context.lockWaitMs > 0 ? Math.round(context.lockWaitMs) : undefined,
      poolWaitMs: context.poolWaitMs >= 1 ? Math.round(context.poolWaitMs) : undefined,
      cacheWaitMs: context.cacheWaitMs >= 1 ? Math.round(context.cacheWaitMs) : undefined,
      engine: facts.engine,
      scopes: facts.scopes === undefined ? undefined : facts.scopes.slice(0, 8).join(' '),
      lockWaitGlobalMs: facts.lockWaitGlobalMs,
      lockWaitScopesMs: facts.lockWaitScopesMs,
      headWaitMs: facts.headWaitMs,
      attempts: facts.attempts,
      retried: facts.retried,
      syncedRows: facts.syncedRows,
      reader: facts.reader,
      limit: facts.limit,
      subjects: facts.subjects,
      upload: facts.upload,
      size: facts.size,
      file: facts.file,
      vercelId: saneId(vercelId) ?? undefined,
      ...deployment(),
      error: facts.error === undefined ? undefined : describeError(facts.error),
    })
    const headers = new Headers(response.headers)
    headers.set(requestIdHeader, context.requestId)
    headers.set('server-timing', serverTiming(context, total))
    return new Response(response.body, {
      status,
      statusText: response.statusText,
      headers,
    })
  })
}
