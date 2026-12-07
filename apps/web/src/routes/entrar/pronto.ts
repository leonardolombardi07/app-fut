import { createFileRoute } from '@tanstack/react-router'

/* Where every sign-in ends: the page learns who is looking, and goes on. */
export const Route = createFileRoute('/entrar/pronto')({
  server: {
    handlers: {
      async GET({ request }) {
        const { handleLanding } = await import('@/lib/server/account')
        return handleLanding(request)
      },
    },
  },
})
