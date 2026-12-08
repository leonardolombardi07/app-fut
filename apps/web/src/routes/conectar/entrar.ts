import { createFileRoute } from '@tanstack/react-router'

/*
 * The OAuth provider's sign-in page for an assistant's request: passed on to
 * the API (`/api/account/agent-sign-in`), which sends a signed-in person back
 * to authorize and anyone else through `/entrar` first, then back here.
 */
export const Route = createFileRoute('/conectar/entrar')({
  server: {
    handlers: {
      async GET({ request }) {
        const [{ forward }, { getRequestIP }] = await Promise.all([
          import('@/lib/api-link/forward'),
          import('@tanstack/react-start/server'),
        ])
        return forward(request, '/api/account/agent-sign-in', getRequestIP())
      },
    },
  },
})
