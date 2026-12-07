import { createFileRoute } from '@tanstack/react-router'

/*
 * Sign-in's own paths (Better Auth): asking for a link, opening it, a
 * provider's way back, the session, signing out. Imported on demand, so none
 * of it reaches the browser.
 */

async function answer({ request }: { request: Request }): Promise<Response> {
  const { handleAuth } = await import('@/lib/server/auth-http')
  return handleAuth(request)
}

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: { GET: answer, POST: answer },
  },
})
