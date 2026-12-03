import { defaultLocale } from '@repo/i18n'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
/* Not the barrel: this layout is on every page, and the barrel is the whole data layer. */
import { FailureNotice } from '@/lib/data/failure-notice'
import { siteHead } from '@/lib/head'
import { IntlProvider } from '@/lib/intl'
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
  headers: () => ({ 'Document-Policy': 'js-profiling' }),
  component: RootComponent,
})

function RootComponent() {
  return (
    <RootDocument>
      <IntlProvider>
        <TooltipProvider>
          <FailureNotice />
          <Outlet />
        </TooltipProvider>
      </IntlProvider>
    </RootDocument>
  )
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
