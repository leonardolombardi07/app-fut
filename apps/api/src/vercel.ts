import { getRequestListener } from '@hono/node-server'
import { app } from './app'

/*
 * The API as a Vercel function (Node, Fluid compute): Vercel's Node launcher
 * calls the module's default export with Node's request and response, which
 * `getRequestListener` turns into the app's `fetch`. Nothing of Vercel's API
 * is used. The function and its route are written by `scripts/build.mjs`.
 */
export default getRequestListener(app.fetch)
