import { createFileRoute } from '@tanstack/react-router'

/*
 * Where every sign-in ends: passed on to the API (`/api/account/landing`),
 * which tells the page who is looking and sends the person on.
 */
export const Route = createFileRoute('/entrar/pronto')({
  server: {
    handlers: {
      async GET({ request }) {
        const [{ forward }, { getRequestIP }] = await Promise.all([
          import('@/lib/api-link/forward'),
          import('@tanstack/react-start/server'),
        ])
        return forward(request, '/api/account/landing', getRequestIP())
      },
    },
  },
})
