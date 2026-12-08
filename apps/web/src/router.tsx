import { createRouter } from '@tanstack/react-router'
import { RouteError, RouteNotFound } from '@/lib/route-states'
import { watchForNewBuild } from '@/lib/stale-build'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  watchForNewBuild()
  return createRouter({
    routeTree,
    scrollRestoration: true,
    /* The app shell's content column scrolls from tablet width up: a new screen starts at its top too. */
    scrollToTopSelectors: ['[data-shell-scroller]'],
    /* A link about to be pressed (hovered, focused or touched) fetches its screen's code. */
    defaultPreload: 'intent',
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: RouteNotFound,
  })
}

declare module '@tanstack/react-router' {
  // Declaration merging requires an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
