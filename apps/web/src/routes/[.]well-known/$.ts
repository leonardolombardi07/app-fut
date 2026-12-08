import { createFileRoute } from '@tanstack/react-router'

/*
 * `/.well-known/*` at this origin's root, passed on to the API: the OAuth
 * metadata an MCP client discovers (`apps/api/src/oauth-http.ts`). An
 * assistant is given this origin's `/api/mcp`, so it looks here first. The
 * prototype has no API: there these are not found.
 */
async function answer({ request }: { request: Request }): Promise<Response> {
  const path = new URL(request.url).pathname
  const [{ forward, apiUrl }, { getRequestIP }] = await Promise.all([
    import('@/lib/api-link/forward'),
    import('@tanstack/react-start/server'),
  ])
  /* Only the OAuth documents, and only with an API: anything else here is not found, as before. */
  if (!oauthDocument.test(path) || apiUrl() === null) {
    return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
  }
  return forward(request, path, getRequestIP())
}

const oauthDocument = /^\/\.well-known\/oauth-(protected-resource|authorization-server)(\/|$)/

export const Route = createFileRoute('/.well-known/$')({
  server: { handlers: { GET: answer } },
})
