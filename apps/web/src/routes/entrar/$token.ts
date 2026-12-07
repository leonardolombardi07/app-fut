import { createFileRoute } from '@tanstack/react-router'

/*
 * A sign-in link: opening it starts the session and goes on to the app. A link
 * that is not one goes to the page that says how to get in.
 */
export const Route = createFileRoute('/entrar/$token')({
  server: {
    handlers: {
      async GET({ request, params }) {
        const { isSecure, playerOf, sessionCookies } = await import('@/lib/server/session')
        let playerId: string | null
        try {
          playerId = await playerOf(params.token)
        } catch (error) {
          console.error('Sign-in failed', error)
          playerId = null
        }
        const headers = new Headers({ 'cache-control': 'no-store' })
        if (playerId === null) {
          headers.set('location', '/entrar')
          return new Response(null, { status: 302, headers })
        }
        for (const cookie of sessionCookies(params.token, playerId, isSecure(request))) {
          headers.append('set-cookie', cookie)
        }
        headers.set('location', '/app')
        return new Response(null, { status: 302, headers })
      },
    },
  },
})
