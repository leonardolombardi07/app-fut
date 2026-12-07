import { createFileRoute } from '@tanstack/react-router'

/* The operator's actions, behind `ADMIN_TOKEN`. See `@/lib/server/admin`. */

async function answer({ request }: { request: Request }): Promise<Response> {
  const { handleAdmin } = await import('@/lib/server/admin')
  return handleAdmin(request)
}

export const Route = createFileRoute('/api/admin/$')({
  server: {
    handlers: { GET: answer, POST: answer },
  },
})
