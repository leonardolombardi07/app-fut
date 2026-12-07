import { createFileRoute } from '@tanstack/react-router'
import { sessionCookie, viewerCookie } from '@/lib/data/wire'

/* The sign-in link stays good (docs/backend.md), so opening it again signs back in. */
export const Route = createFileRoute('/sair')({
  server: {
    handlers: {
      async GET({ request }) {
        const { observe } = await import('@/lib/server/observe')
        return observe(request, () => {
          const headers = new Headers({ 'cache-control': 'no-store', location: '/' })
          const gone = 'Path=/; Max-Age=0; SameSite=Lax'
          headers.append('set-cookie', `${sessionCookie}=; HttpOnly; ${gone}`)
          headers.append('set-cookie', `${viewerCookie}=; ${gone}`)
          return Promise.resolve(new Response(null, { status: 302, headers }))
        })
      },
    },
  },
})
