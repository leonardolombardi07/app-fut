import { getRequestListener } from '@hono/node-server'
import { app } from './app'
import { keepAliveWith } from './report'

/*
 * The API as a Vercel function (Node, Fluid compute): Vercel's Node launcher
 * calls the module's default export with Node's request and response, which
 * `getRequestListener` turns into the app's `fetch`. The function and its
 * route are written by `scripts/build.mjs`.
 */

/*
 * The one piece of Vercel's API used: `waitUntil`, so a report to Sentry
 * (`report.ts`) is finished before the function is frozen. Read from the
 * request's context the launcher keeps under this symbol, as
 * `@vercel/functions` does, without loading that package (and all else it
 * holds) on every cold start. Absent, a report may be cut short; nothing else.
 */
keepAliveWith((work) => {
  const holder: unknown = Reflect.get(globalThis, Symbol.for('@vercel/request-context'))
  if (typeof holder !== 'object' || holder === null || !('get' in holder)) return
  const { get } = holder
  if (typeof get !== 'function') return
  const context: unknown = get.call(holder)
  if (typeof context !== 'object' || context === null || !('waitUntil' in context)) return
  const { waitUntil } = context
  if (typeof waitUntil === 'function') waitUntil.call(context, work)
})

export default getRequestListener(app.fetch)
