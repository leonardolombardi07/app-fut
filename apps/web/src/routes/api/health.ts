import { createFileRoute } from '@tanstack/react-router'

/* Whether the store answers, and which build is running. See `@/lib/server/health`. */
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      async GET({ request }) {
        const { handleHealth } = await import('@/lib/server/health')
        return handleHealth(request)
      },
    },
  },
})
