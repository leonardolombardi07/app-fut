import { createFileRoute } from '@tanstack/react-router'
import { sessionCookie, viewerCookie } from '@/lib/data/wire'

/*
 * Signing out of this browser: both cookies go, then the home page. The
 * sign-in link stays good (docs/backend.md), so opening it again signs back in.
 */
export const Route = createFileRoute('/sair')({
  server: {
    handlers: {
      GET() {
        const headers = new Headers({ 'cache-control': 'no-store', location: '/' })
        const gone = 'Path=/; Max-Age=0; SameSite=Lax'
        headers.append('set-cookie', `${sessionCookie}=; HttpOnly; ${gone}`)
        headers.append('set-cookie', `${viewerCookie}=; ${gone}`)
        return new Response(null, { status: 302, headers })
      },
    },
  },
})
