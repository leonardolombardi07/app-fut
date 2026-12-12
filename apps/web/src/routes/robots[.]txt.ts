import { createFileRoute } from '@tanstack/react-router'
import { siteHref } from '@/lib/head'

/*
 * Served rather than kept in `public/`: the sitemap's address is absolute.
 * Nothing a page shows is closed here. A private page says `noindex` itself,
 * which a crawler must be let in to read, and the crawlers that draw link
 * previews obey this file: closing `/app` would leave a pasted link bare.
 * Only the API is closed, which is no page.
 */
export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET() {
        const lines = [
          'User-agent: *',
          'Allow: /',
          'Disallow: /api/',
          '',
          `Sitemap: ${siteHref('/sitemap.xml')}`,
          '',
        ]
        return new Response(lines.join('\n'), {
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
