import { createFileRoute } from '@tanstack/react-router'

/*
 * Every `/api/*` path of this origin, passed on to the API (`apps/api`) as it
 * came, and its answer back as it went (`@/lib/api-link/forward`). The
 * prototype never reaches it: its service worker answers these paths in the
 * page. Imported on demand, so none of it reaches the browser.
 */

async function answer({ request }: { request: Request }): Promise<Response> {
  const [{ forward }, { getRequestIP }] = await Promise.all([
    import('@/lib/api-link/forward'),
    import('@tanstack/react-start/server'),
  ])
  return forward(request, new URL(request.url).pathname, getRequestIP())
}

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: answer,
      HEAD: answer,
      POST: answer,
      PUT: answer,
      PATCH: answer,
      DELETE: answer,
      OPTIONS: answer,
    },
  },
})
