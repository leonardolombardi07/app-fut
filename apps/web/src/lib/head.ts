import { resolveTheme } from '@repo/design-tokens'
import { defaultLocale, type MessageKey } from '@repo/i18n'
import { messageText as text } from './messages'
import { dot } from './punctuation'

/*
 * The document head of every page, from one place. A route's `head` runs
 * outside React and before any data has loaded, so it reads messages directly
 * and says only what is true of the screen itself; the group, player or
 * championship a screen shows is named on the screen. Router keeps the
 * deepest route's title and each meta `name` or `property` once, so a layout
 * route sets what its subtree shares (a description, `noindex`) and a leaf
 * sets its title, overriding the root's.
 */

/** The light theme's surface, as a value: the head cannot read CSS variables. */
const lightSurface = resolveTheme('light').surface

/**
 * Where the app is served, for the absolute links that leave it: share
 * previews need an absolute image and URL. Set `VITE_SITE_URL` when deploying.
 */
const siteUrl = siteOrigin()

function siteOrigin(): string {
  const configured: unknown = import.meta.env.VITE_SITE_URL
  return typeof configured === 'string' && configured !== '' ? configured : 'http://localhost:3000'
}

/** Absolute URL of a path on the site, usable on the server. */
export function siteHref(path: string): string {
  return new URL(path, siteUrl).toString()
}

type Meta =
  { title: string } | { name: string; content: string } | { property: string; content: string }
type Link = { rel: string; href: string; sizes?: string; type?: string }

type PageHead = {
  /** The page's own name; the product's name follows it. Left out, the product's name alone. */
  title?: MessageKey
  /** What the page is for, in a sentence: search results and link previews show it. */
  description?: MessageKey
  /**
   * The page's own address, for public pages only: it becomes the canonical
   * link and the preview's URL. Signed-in screens have none to share.
   */
  path?: string
  /** Kept out of search results: signed-in screens, private links and tools. */
  hidden?: boolean
}

/** Head tags for one page. */
export function pageHead({ title, description, path, hidden = false }: PageHead): {
  meta: Meta[]
  links: Link[]
} {
  const name = text('app.name')
  const full = title === undefined ? name : `${text(title)}${dot}${name}`
  const meta: Meta[] = [
    { title: full },
    { property: 'og:title', content: full },
    { name: 'twitter:title', content: full },
  ]
  if (description !== undefined) {
    meta.push(
      { name: 'description', content: text(description) },
      { property: 'og:description', content: text(description) },
      { name: 'twitter:description', content: text(description) },
    )
  }
  if (hidden) meta.push({ name: 'robots', content: 'noindex, nofollow' })
  const links: Link[] = []
  if (path !== undefined) {
    meta.push({ property: 'og:url', content: siteHref(path) })
    links.push({ rel: 'canonical', href: siteHref(path) })
  }
  return { meta, links }
}

/** What every page carries: the defaults a page overrides, the icons, the share image. */
export function siteHead(): { meta: Meta[]; links: Link[] } {
  const name = text('app.name')
  const image = siteHref('/og.png')
  const own = pageHead({ description: 'meta.description' })
  return {
    meta: [
      ...own.meta,
      { name: 'application-name', content: name },
      { name: 'apple-mobile-web-app-title', content: name },
      /* The browser's own bar matches the light theme's surface, the default. */
      { name: 'theme-color', content: lightSurface },
      { property: 'og:site_name', content: name },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: defaultLocale.replace('-', '_') },
      { property: 'og:image', content: image },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: `${name}${dot}${text('meta.tagline')}` },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: image },
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }
}
