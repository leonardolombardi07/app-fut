import type { ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { IntlProvider } from 'react-intl'
import { defaultLocale, messages } from '@repo/i18n'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: messages[defaultLocale]['app.name'] },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  component: RootComponent,
})

function RootComponent() {
  return (
    <RootDocument>
      <IntlProvider locale={defaultLocale} messages={messages[defaultLocale]}>
        <Outlet />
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
      <body className="bg-surface text-text">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
