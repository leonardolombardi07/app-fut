import { resolveTheme } from '@repo/design-tokens'
import { defaultLocale, type MessageKey } from '@repo/i18n'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import { cards, isSiteCard, type CardName } from './link-preview/cards'
import { cardFiles } from './link-preview/cards.gen'
import { messageText as text } from './messages'
import { dot } from './punctuation'

/*
 * The document head of every page, from one place: the tab's title, what a
 * search engine reads and what a chat app shows for a shared link
 * (docs/design/link-previews.md). A route's `head` runs outside React and
 * before any data has loaded, so it reads messages directly and says only
 * what is true of the screen itself; the group, player or championship a
 * screen shows is named on the screen. Router keeps the deepest route's title
 * and each meta `name` or `property` once, so a layout route sets what its
 * subtree shares (a description, `noindex`) and a leaf sets its title,
 * overriding the root's.
 *
 * Three sources, the later winning: the page's own messages, its share card
 * (`link-preview/cards.ts`: a picture, and words where the page gives none),
 * and what the server made from the page's data (`shared`), only for what a
 * signed-out reader may see.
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
function configuredSite(): string | undefined {
  const configured: unknown = import.meta.env.VITE_SITE_URL
  return typeof configured === 'string' && configured !== '' ? configured : undefined
}

function siteOrigin(): string {
  return configuredSite() ?? servedOrigin() ?? 'http://localhost:3000'
}

/**
 * Whether a search engine may index what this host serves: only the site
 * `VITE_SITE_URL` names (production's). Staging, a preview, a deployment's own
 * address and a build without the variable are kept out, so the real
 * championships are never found twice under another host.
 */
export function indexable(): boolean {
  const site = configuredSite()
  const served = servedOrigin()
  if (site === undefined || served === undefined) return false
  return new URL(served).host === new URL(site).host
}

/** Absolute URL of a path on the site, usable on the server. */
export function siteHref(path: string): string {
  return new URL(path, siteOrigin()).toString()
}

/** One schema.org description, as JSON-LD. */
export type StructuredData = { '@context': 'https://schema.org'; '@type': string } & Record<
  string,
  unknown
>

type Meta =
  { title: string } | { name: string; content: string } | { property: string; content: string }
type Link = { rel: string; href: string; sizes?: string; type?: string }
type Script = { type: 'application/ld+json'; children: string }
type Head = { meta: Meta[]; links: Link[]; scripts: Script[] }

/** Data as a script's text: a name typed by a person must not be able to close the script. */
function dataScript(data: StructuredData): Script {
  return {
    type: 'application/ld+json',
    children: JSON.stringify(data).replace(/</g, String.raw`\u003c`),
  }
}

/** A preview's picture: 1200x630, PNG, at an address that changes when the picture does. */
export type SharedImage = { url: string; alt: string }

/** Every share picture's size: the one each chat app draws large. */
const imageWidth = 1200
const imageHeight = 630

/**
 * A preview made on the server from the page's data (`lib/link-preview/preview.ts`):
 * its text is final, so it overrides the page's own title and description.
 */
export type SharedPreview = {
  /** The page's own name, without the product's. */
  title: string
  description: string
  /** The page's own address, for `og:url` and the canonical link. */
  path: string
  image?: SharedImage
  /** What a search engine may read as data. Only on a page it may index. */
  data?: StructuredData[]
}

type PageHead = {
  /** The page's own name; the product's name follows it in the tab. Left out, the product's name alone. */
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
  /**
   * The page's share card: its picture, and its name and sentence where
   * `title` and `description` are left out. Left out, the site's card.
   */
  card?: CardName
  /** What a search engine may read as data. Only on a page it may index. */
  data?: StructuredData[]
  /** What the server knows of the page, when it knows anything: it wins over the above. */
  shared?: SharedPreview | null | undefined
}

/** A card's picture, and its words for who cannot see it. */
function cardImage(name: CardName): SharedImage {
  const card = cards[name]
  return {
    url: siteHref(cardFiles[name]),
    alt: [card.title, card.headline, card.description].map((key) => text(key)).join(dot),
  }
}

/** Head tags for one page. */
export function pageHead({
  title,
  description,
  path,
  hidden = false,
  card,
  data,
  shared,
}: PageHead): Head {
  const name = text('app.name')
  const named = card === undefined || isSiteCard(card) ? undefined : cards[card]
  const titleKey = title ?? named?.title
  const own = shared ? shared.title : titleKey === undefined ? undefined : text(titleKey)
  /* The tab says whose page it is; a preview shows the site's name on its own line. */
  const meta: Meta[] = [
    { title: own === undefined ? name : `${own}${dot}${name}` },
    { property: 'og:title', content: own ?? name },
    { name: 'twitter:title', content: own ?? name },
  ]
  const descriptionKey = description ?? named?.description
  const said = shared
    ? shared.description
    : descriptionKey === undefined
      ? undefined
      : text(descriptionKey)
  if (said !== undefined) {
    meta.push(
      { name: 'description', content: said },
      { property: 'og:description', content: said },
      { name: 'twitter:description', content: said },
    )
  }
  const kept = hidden || !indexable()
  if (kept) meta.push({ name: 'robots', content: 'noindex, nofollow' })
  const links: Link[] = []
  const at = shared ? shared.path : path
  if (at !== undefined) {
    meta.push({ property: 'og:url', content: siteHref(at) })
    links.push({ rel: 'canonical', href: siteHref(at) })
  }
  const image = shared?.image ?? (card === undefined ? undefined : cardImage(card))
  if (image) {
    meta.push(
      { property: 'og:image', content: image.url },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: String(imageWidth) },
      { property: 'og:image:height', content: String(imageHeight) },
      { property: 'og:image:alt', content: image.alt },
      { name: 'twitter:image', content: image.url },
      { name: 'twitter:image:alt', content: image.alt },
    )
  }
  /* Data is for an index: a page kept out of it carries none. */
  const scripts = kept ? [] : (shared?.data ?? data ?? []).map(dataScript)
  return { meta, links, scripts }
}

/** What every page carries: the defaults a page overrides, the icons, the site's share card. */
export function siteHead(): Head {
  const name = text('app.name')
  const own = pageHead({ description: 'meta.description', card: 'brand' })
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
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    scripts: [],
  }
}

/** The site itself, for the landing page: the name a search engine shows for it. */
export function siteData(): StructuredData {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: text('app.name'),
    description: text('meta.description'),
    url: siteHref('/'),
    inLanguage: defaultLocale,
  }
}
