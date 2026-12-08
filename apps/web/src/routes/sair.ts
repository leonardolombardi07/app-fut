import { createFileRoute } from '@tanstack/react-router'

/*
 * Signing out, at the address people know: passed on to the API
 * (`/api/account/sign-out`), which ends the session, so its cookie is worth
 * nothing anywhere, and takes both cookies off this browser.
 */
export const Route = createFileRoute('/sair')({
  server: {
    handlers: {
      async GET({ request }) {
        const [{ forward }, { getRequestIP }] = await Promise.all([
          import('@/lib/api-link/forward'),
          import('@tanstack/react-start/server'),
        ])
        return forward(request, '/api/account/sign-out', getRequestIP())
      },
    },
  },
})
