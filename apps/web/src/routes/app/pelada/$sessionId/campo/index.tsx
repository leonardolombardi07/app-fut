import { createFileRoute, redirect } from '@tanstack/react-router'

/**
 * The day's live screen moved to `ao-vivo` (C30.10: on screen "campo" is a
 * court). A request is answered with a permanent redirect; a navigation
 * inside the app moves on the same way.
 */
export const Route = createFileRoute('/app/pelada/$sessionId/campo/')({
  server: {
    handlers: {
      GET({ request }) {
        const url = new URL(request.url)
        const to = url.pathname.replace(/\/campo\/?$/, '/ao-vivo')
        /* Relative: behind the host's proxy, request.url may not carry the public origin. */
        return new Response(null, { status: 301, headers: { Location: `${to}${url.search}` } })
      },
    },
  },
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/app/pelada/$sessionId/ao-vivo', params, replace: true })
  },
})
