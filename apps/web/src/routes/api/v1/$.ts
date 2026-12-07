import { createFileRoute } from '@tanstack/react-router'

/*
 * The contract's API, served by the app's own server when a store is
 * configured (`DATABASE_URL`). The prototype never reaches it: its service
 * worker answers these paths in the page. Everything the server needs is
 * imported on demand, so none of it weighs on what the browser loads.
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
