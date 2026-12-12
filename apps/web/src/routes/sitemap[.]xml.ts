import { createFileRoute } from '@tanstack/react-router'
import { indexable, siteHref } from '@/lib/head'

/*
 * The pages a search engine is asked to read: the ones that are the same for
 * everyone. A published championship is found by its link, not listed here:
 * no query lists them all to someone signed out. Only on the site's own
 * host (`robots.txt`): elsewhere there is none.
 */
const paths = ['/', '/privacidade', '/termos']

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET() {
        if (!indexable()) {
          return new Response(null, {
            status: 404,
            headers: { 'cache-control': 'public, max-age=3600' },
          })
        }
        const urls = paths.map((path) => `<url><loc>${siteHref(path)}</loc></url>`)
        const xml = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          '</urlset>',
          '',
        ]
        return new Response(xml.join('\n'), {
          headers: {
            'content-type': 'application/xml; charset=utf-8',
            'cache-control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
