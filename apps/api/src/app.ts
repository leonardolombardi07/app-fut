import { Hono } from 'hono'
import { withCaller } from './caller'

/*
 * The API: one Hono app, a `fetch` handler, served under `/api` itself so
 * whatever sits in front (the web app's forward, a host's router) passes
 * paths through unchanged. Hono only routes: every handler takes the Web
 * `Request` and answers a `Response`, and writes its own request line
 * (`observe.ts`). Each area is imported when first asked for, so a cold
 * start loads only what its first request needs.
 *
 * Entries: `node.ts` (a plain Node server: local runs, a container) and
 * `vercel.ts` (a Vercel function). Neither adds anything a request sees.
 */

type Handler = (request: Request) => Promise<Response>

function serve(load: () => Promise<Handler>): (c: { req: { raw: Request } }) => Promise<Response> {
  return async function answer(c) {
    const handle = await load()
    return handle(withCaller(c.req.raw))
  }
}

export const app = new Hono()

app.on(
  ['GET', 'POST', 'PUT'],
  '/api/v1/*',
  serve(async () => (await import('./http')).handleApi),
)
app.on(
  ['GET', 'POST'],
  '/api/admin/*',
  serve(async () => (await import('./admin')).handleAdmin),
)
app.get(
  '/api/health',
  serve(async () => (await import('./health')).handleHealth),
)
app.on(
  ['GET', 'POST'],
  '/api/auth/*',
  serve(async () => (await import('./auth-http')).handleAuth),
)
/* What `/sair` and `/entrar/pronto` on the web app pass on to. */
app.get(
  '/api/account/sign-out',
  serve(async () => (await import('./account')).handleSignOut),
)
app.get(
  '/api/account/landing',
  serve(async () => (await import('./account')).handleLanding),
)
/* What `/conectar/entrar` passes on to: an agent's sign-in, resumed (`account.ts`). */
app.get(
  '/api/account/agent-sign-in',
  serve(async () => (await import('./account')).handleAgentSignIn),
)
app.on(
  ['GET', 'POST', 'PUT', 'DELETE'],
  '/api/account/*',
  serve(async () => (await import('./account')).handleAccount),
)
app.on(
  ['GET', 'POST', 'DELETE'],
  '/api/mcp',
  serve(async () => (await import('./mcp')).handleMcp),
)
/* OAuth for agents: the metadata a connector discovers, at the origin's root (`oauth-http.ts`). */
app.get(
  '/.well-known/*',
  serve(async () => (await import('./oauth-http')).handleWellKnown),
)
