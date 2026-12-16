import { createFileRoute, redirect } from '@tanstack/react-router'

const from = '/app/campo/'

/** The same address under `/app/local/`, its area and search kept. */
function moved(pathname: string, search: string): string {
  return `/app/local/${pathname.slice(from.length)}${search}`
}

/**
 * A venue's pages moved to `/app/local/` (C30.10: on screen "campo" is a
 * court). Links shared in chats keep working: a request is answered with a
 * permanent redirect, and a navigation inside the app moves on the same way.
 */
export const Route = createFileRoute('/app/campo/$')({
  server: {
    handlers: {
      GET({ request }) {
        const url = new URL(request.url)
        return Response.redirect(new URL(moved(url.pathname, url.search), url), 301)
      },
    },
  },
  beforeLoad: ({ location }) => {
    throw redirect({ href: moved(location.pathname, location.searchStr), replace: true })
  },
})
