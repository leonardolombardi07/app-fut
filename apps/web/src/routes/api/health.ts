import { createFileRoute } from '@tanstack/react-router'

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
