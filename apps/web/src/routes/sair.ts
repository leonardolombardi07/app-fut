import { createFileRoute } from '@tanstack/react-router'

/*
 * Signing out: the session ends on the server, so its cookie is worth
 * nothing anywhere, and both cookies leave this browser.
 */
export const Route = createFileRoute('/sair')({
  server: {
    handlers: {
      async GET({ request }) {
        const { handleSignOut } = await import('@/lib/server/account')
        return handleSignOut(request)
      },
    },
  },
})
