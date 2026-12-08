import { createFileRoute } from '@tanstack/react-router'

/*
 * `/.well-known/*` at this origin's root, passed on to the API: the OAuth
 * metadata an MCP client discovers (`apps/api/src/oauth-http.ts`). An
 * assistant is given this origin's `/api/mcp`, so it looks here first.
 */
async function answer({ request }: { request: Request }): Promise<Response> {
  const [{ forward }, { getRequestIP }] = await Promise.all([
    import('@/lib/api-link/forward'),
    import('@tanstack/react-start/server'),
  ])
  return forward(request, new URL(request.url).pathname, getRequestIP())
}

export const Route = createFileRoute('/.well-known/$')({
  server: { handlers: { GET: answer } },
})
