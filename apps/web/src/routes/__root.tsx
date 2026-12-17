import { defaultLocale } from '@repo/i18n'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  rootRouteId,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { NavigationProgress } from '@/components/ui/navigation-progress'
/* Not the barrel: this layout is on every page, and the barrel is the whole data layer. */
import { Toaster } from '@/lib/data/toaster'
import { siteHead, type SharedPreview } from '@/lib/head'
import { IntlProvider } from '@/lib/intl'
import { startTelemetry } from '@/lib/telemetry'
import appCss from '../styles.css?url'

/** A pelada's own screen in the app, not one of its areas (`placar`, `caixa`), which keep their cards. */
const sessionScreen = /^\/app\/pelada\/([^/]+)\/?$/

/** What the server may say of the page asked for, before any of it renders (`/app` reads it). */
type RootData = { shared: SharedPreview | null }

/**
 * The signed-in area renders in the browser only, so its head cannot load
 * data; this layout is rendered on the server for every page, so it asks
 * here, for a pelada's screen alone: when and where it is, the same for
 * everyone (docs/design/link-previews.md). Only where the page is first
 * served: the browser build drops the branch, and the server code with it.
 * Never the reason a page fails or waits long: no answer keeps the card.
 */
function rootData(pathname: string): RootData | Promise<RootData> {
  if (!import.meta.env.SSR || import.meta.env.VITE_PROTOTYPE !== '0') return { shared: null }
  const sessionId = sessionScreen.exec(pathname)?.[1]
  if (sessionId === undefined) return { shared: null }
  return import('@/lib/link-preview/preview')
    .then(async ({ sessionScreenPreview }) => ({
      shared: (await sessionScreenPreview(sessionId)) ?? null,
    }))
    .catch(() => ({ shared: null }))
}

function isRootData(data: unknown): data is RootData {
  return typeof data === 'object' && data !== null && 'shared' in data
}

/**
 * What the server said of the page, for a head below this layout. Read from
 * the matches at run time: the route tree's types cannot name the root's data
 * inside a route the tree itself is made of.
 */
export function sharedPreviewOf(
  matches: readonly { routeId: string; loaderData?: unknown }[],
): SharedPreview | null {
  const data = matches.find((match) => match.routeId === rootRouteId)?.loaderData
  return isRootData(data) ? data.shared : null
}

export const Route = createRootRoute({
  loader: ({ location }) => rootData(location.pathname),
  head: () => {
    const site = siteHead()
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        ...site.meta,
      ],
      links: [{ rel: 'stylesheet', href: appCss }, ...site.links],
    }
  },
  component: RootComponent,
})

function RootComponent() {
  const router = useRouter()
  useEffect(() => {
    /* A route as its pattern (`/app/$groupId/`): an address may hold ids and tokens. */
    startTelemetry(() => router.state.matches.at(-1)?.fullPath ?? null)
  }, [router])
  return (
    <RootDocument>
      <IntlProvider>
        <Toaster />
        <RouteProgress />
        <Outlet />
      </IntlProvider>
    </RootDocument>
  )
}

/** Its own leaf, so a navigation starting or ending re-renders only the bar, never the page. */
function RouteProgress() {
  const pending = useRouterState({ select: (state) => state.status === 'pending' })
  return <NavigationProgress active={pending} />
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={defaultLocale} data-theme="light">
      <head>
        <HeadContent />
      </head>
      <body className="bg-surface text-text antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
