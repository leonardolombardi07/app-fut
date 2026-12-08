import { serve } from '@hono/node-server'
import { app } from './app'
import { buildCommit } from './build'
import { writeLine } from './context'

/*
 * The API as a plain Node server: `pnpm --filter @repo/api start` after a
 * build, for local runs and, when the worker comes, a container. `PORT`,
 * else 3001.
 */
const port = Number(process.env.PORT ?? 3001)

serve({ fetch: app.fetch, port }, (info) => {
  writeLine({ level: 'info', event: 'api.listening', port: info.port, commit: buildCommit })
})
