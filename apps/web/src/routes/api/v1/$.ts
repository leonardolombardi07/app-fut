import { createFileRoute } from '@tanstack/react-router'

/*
 * The prototype never reaches it: its service worker answers these paths in
 * the page. Imported on demand so none of the server code reaches the browser.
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
