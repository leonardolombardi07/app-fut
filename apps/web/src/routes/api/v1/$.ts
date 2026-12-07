import { createFileRoute } from '@tanstack/react-router'

/*
 * The contract's API on the app's own server (`DATABASE_URL`). The prototype
 * never reaches it: its service worker answers these paths in the page. The
 * server code is imported on demand so none of it reaches the browser.
 */

async function answer({ request }: { request: Request }): Promise<Response> {
  const { handleApi } = await import('@/lib/server/http')
  return handleApi(request)
}

export const Route = createFileRoute('/api/v1/$')({
  server: {
    handlers: { GET: answer, POST: answer, PUT: answer },
  },
})
