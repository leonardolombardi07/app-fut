import { createFileRoute } from '@tanstack/react-router'
import { indexable, siteHref } from '@/lib/head'

/*
 * Served rather than kept in `public/`: it depends on the host, and the
 * sitemap's address is absolute. On the site's own host nothing a page shows
 * is closed: a private page says `noindex` itself, which a crawler must be let
 * in to read, and the crawlers that draw link previews obey this file, so
 * closing `/app` would leave a pasted link bare. Only the API is closed, which
 * is no page.
 *
 * Any other host (staging, a preview, a deployment's own address) closes
 * everything to search engines, and stays open to the crawlers that only draw
 * link previews, so a link can still be tried there.
 */
const previewCrawlers = [
  'facebookexternalhit',
  'Twitterbot',
  'LinkedInBot',
  'Slackbot',
  'Slackbot-LinkExpanding',
  'Discordbot',
  'TelegramBot',
]

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET() {
        const lines = indexable()
          ? [
              'User-agent: *',
              'Allow: /',
              'Disallow: /api/',
              '',
              `Sitemap: ${siteHref('/sitemap.xml')}`,
            ]
          : [
              'User-agent: *',
              'Disallow: /',
              '',
              ...previewCrawlers.map((name) => `User-agent: ${name}`),
              'Allow: /',
              'Disallow: /api/',
            ]
        return new Response([...lines, ''].join('\n'), {
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
