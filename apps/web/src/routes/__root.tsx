import { defaultLocale } from '@repo/i18n'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { NavigationProgress } from '@/components/ui/navigation-progress'
import { TooltipProvider } from '@/components/ui/tooltip'
/* Not the barrel: this layout is on every page, and the barrel is the whole data layer. */
import { Toaster } from '@/lib/data/toaster'
import { siteHead } from '@/lib/head'
import { IntlProvider } from '@/lib/intl'
import { startTelemetry } from '@/lib/telemetry'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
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
        <TooltipProvider>
          <Toaster />
          <RouteProgress />
          <Outlet />
        </TooltipProvider>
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
