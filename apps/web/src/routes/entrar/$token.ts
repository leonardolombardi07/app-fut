import { createFileRoute } from '@tanstack/react-router'

/*
 * A sign-in link: opening it starts the session and goes on to the app, or to
 * the pelada whose address sent the person here (`returnPath`). A link
 * that is not one goes to the page that says how to get in. Observed like the
 * API, with the token masked: the route is logged as `/entrar/{token}`.
 */
export const Route = createFileRoute('/entrar/$token')({
  server: {
    handlers: {
      async GET({ request, params }) {
        const [{ isSecure, playerOf, sessionCookies }, { note }, { observe }, wire] =
          await Promise.all([
            import('@/lib/server/session'),
            import('@/lib/server/context'),
            import('@/lib/server/observe'),
            import('@/lib/data/wire'),
          ])
        return observe(request, async () => {
          let playerId: string | null
          try {
            playerId = await playerOf(params.token)
          } catch (error) {
            /* Sent on to `/entrar`, and written down with the request. */
            note({ error })
            playerId = null
          }
          const headers = new Headers({ 'cache-control': 'no-store' })
          if (playerId === null) {
            /* Kept: "the link did not work" is something a person comes asking about. */
            note({ caller: 'anonymous', outcome: 'unknownLink', durable: true })
            headers.set('location', '/entrar')
            return new Response(null, { status: 302, headers })
          }
          note({ caller: 'member', actor: playerId })
          for (const cookie of sessionCookies(params.token, playerId, isSecure(request))) {
            headers.append('set-cookie', cookie)
          }
          const back = wire.returnPath(
            wire.cookieValue(request.headers.get('cookie') ?? '', wire.returnCookie),
          )
          /* Used once: the next sign-in goes to the app. */
          headers.append('set-cookie', `${wire.returnCookie}=; Path=/; Max-Age=0; SameSite=Lax`)
          headers.set('location', back ?? '/app')
          return new Response(null, { status: 302, headers })
        })
      },
    },
  },
})
