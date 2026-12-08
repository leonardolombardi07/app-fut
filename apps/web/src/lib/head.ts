import { resolveTheme } from '@repo/design-tokens'
import { defaultLocale, type MessageKey } from '@repo/i18n'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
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
 * Where this page was asked for: the request on the server (its host as the
 * server received it, not a forwarded one a caller could make up), the page's
 * own address in the browser. Each build keeps only its own half.
 */
const servedOrigin = createIsomorphicFn()
  .server((): string | undefined => {
    try {
      return getRequestUrl({ xForwardedHost: false }).origin
    } catch {
      /* Outside a request (a build step): there is no origin to tell. */
      return undefined
    }
  })
  .client((): string | undefined => window.location.origin)

/**
 * Where the app is served, for the absolute links that leave it: share
 * previews need an absolute image and URL. `VITE_SITE_URL` names it; without
 * it, a deployment or a preview is named by the request that reached it.
 */
function siteOrigin(): string {
  const configured: unknown = import.meta.env.VITE_SITE_URL
  if (typeof configured === 'string' && configured !== '') return configured
  return servedOrigin() ?? 'http://localhost:3000'
}

/** Absolute URL of a path on the site, usable on the server. */
export function siteHref(path: string): string {
  return new URL(path, siteOrigin()).toString()
}

type Meta =
  { title: string } | { name: string; content: string } | { property: string; content: string }
type Link = { rel: string; href: string; sizes?: string; type?: string }

/**
 * A preview made on the server from the page's data (`lib/link-preview/preview.ts`):
 * its text is final, so it overrides the page's own title and description.
 */
export type SharedPreview = {
  title: string
  description: string
  /** The page's own address, for `og:url` and the canonical link. */
  path: string
  image?: { url: string; width: number; height: number; alt: string }
}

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
  /** What the server knows of the page, when it knows anything: it wins over the above. */
  shared?: SharedPreview | null | undefined
}

/** Head tags for one page. */
export function pageHead({ title, description, path, hidden = false, shared }: PageHead): {
  meta: Meta[]
  links: Link[]
} {
  const name = text('app.name')
  const full = shared ? shared.title : title === undefined ? name : `${text(title)}${dot}${name}`
  const meta: Meta[] = [
    { title: full },
    { property: 'og:title', content: full },
    { name: 'twitter:title', content: full },
  ]
  const said = shared
    ? shared.description
    : description === undefined
      ? undefined
      : text(description)
  if (said !== undefined) {
    meta.push(
      { name: 'description', content: said },
      { property: 'og:description', content: said },
      { name: 'twitter:description', content: said },
    )
  }
  if (hidden) meta.push({ name: 'robots', content: 'noindex, nofollow' })
  const links: Link[] = []
  const at = shared ? shared.path : path
  if (at !== undefined) {
    meta.push({ property: 'og:url', content: siteHref(at) })
    links.push({ rel: 'canonical', href: siteHref(at) })
  }
  const image = shared?.image
  if (image) {
    meta.push(
      { property: 'og:image', content: image.url },
      { property: 'og:image:width', content: String(image.width) },
      { property: 'og:image:height', content: String(image.height) },
      { property: 'og:image:alt', content: image.alt },
      { name: 'twitter:image', content: image.url },
    )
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
