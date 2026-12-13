import { createFileRoute } from '@tanstack/react-router'

/*
 * The one page the offline worker keeps for every address under `/app`
 * (docs/design/offline-day.md, section 4). The build writes it as a file
 * after the server is built (`spa.prerender` in `vite.config.ts`): a static
 * host serves that file and never asks here. A Node server lists its public
 * files while it is built, before this one exists, so there it is read from
 * the disk beside the server. Where the build wrote none (`pnpm dev`) there
 * is no page, and no worker that would ask.
 */

const file = 'public/app-shell.html'

async function read(): Promise<string | undefined> {
  const { readFile } = await import('node:fs/promises')
  /* The handler's own file sits one or more folders inside the server's. */
  let folder = new URL('./', import.meta.url)
  for (let level = 0; level < 5; level += 1) {
    try {
      return await readFile(new URL(file, folder), 'utf8')
    } catch {
      folder = new URL('../', folder)
    }
  }
  return undefined
}

export const Route = createFileRoute('/app-shell.html')({
  server: {
    handlers: {
      async GET() {
        const page = await read()
        if (page === undefined) return new Response(null, { status: 404 })
        return new Response(page, {
          headers: {
            'content-type': 'text/html; charset=utf-8',
            /* Each release has its own: the worker asks again at every install. */
            'cache-control': 'no-cache',
          },
        })
      },
    },
  },
})
