import { resolveFixed } from '@repo/design-tokens'
import { defaultLocale, messages } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'

/*
 * The web app manifest, served rather than kept in `public/`: the product's
 * name lives only in the messages. Installed, the app opens on the signed-in
 * area. The icons are rendered by `apps/web/scripts/brand-assets.ts`.
 */
export const Route = createFileRoute('/manifest.webmanifest')({
  server: {
    handlers: {
      GET() {
        const text = messages[defaultLocale]
        /* The brand's ink, the stage the icons are drawn on. */
        const ink = resolveFixed().stage
        const manifest = {
          name: text['app.name'],
          short_name: text['app.name'],
          description: text['meta.description'],
          lang: defaultLocale,
          start_url: '/app',
          scope: '/',
          display: 'standalone',
          background_color: ink,
          theme_color: ink,
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: '/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        }
        return new Response(JSON.stringify(manifest), {
          headers: {
            'content-type': 'application/manifest+json',
            'cache-control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
