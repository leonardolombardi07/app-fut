import { createHash } from 'node:crypto'
import {
  LocalDateTime,
  localInstant,
  wholeDays,
  type QueryResult,
  type Session,
} from '@repo/domain'
import { siteHref, type SharedPreview, type StructuredData } from '@/lib/head'
import { messageText as text } from '@/lib/messages'
import { dot } from '@/lib/punctuation'
import { askQuery } from '@/lib/api-link/ask'
import { type Picture } from './share-image'

/*
 * What a link preview says when the page's own data may be said, made on the
 * web app's server for the page's head: a chat app fetches the HTML and runs
 * no script (docs/design/link-previews.md). The data comes from the API's
 * named queries (`ask.ts`): a championship's preview from what its public
 * page shows anyway (`championship`), a pelada's from `sessionAt`, which says
 * its name and nothing else, and only to a member of its group its id. Server
 * code only, imported on demand.
 *
 * The page's words are asked as the visitor, since the page is theirs. A
 * picture is asked as no one: it is kept and handed to everyone alike, so it
 * holds only what a signed-out stranger is told.
 *
 * When the API cannot be reached the page fails (`ApiUnreachable`) rather
 * than hang; when it answers without a result (not found, limited, down for
 * a migration) the page keeps its card.
 */

/** The text and picture of one page's preview, ready to place in the head. */
export type Preview = SharedPreview

/** A championship's address as the server answers it: its page, or the address it has now. */
export type CompetitionPage =
  { kind: 'shown'; preview: Preview } | { kind: 'moved'; address: string }

/** A pelada's address as the API answers it for the visitor (`sessionAt`). */
export type SessionLanding =
  | { kind: 'member'; sessionId: Session['id'] }
  | { kind: 'moved'; address: string }
  /** `preview`: its name and picture, only from its own chosen address. */
  | { kind: 'visitor'; preview: Preview | undefined }

type Championship = QueryResult<'championship'>

/** Bumped when the pictures' layout changes, so every one gets a new address. */
const layoutVersion = 2

/** A championship's dates in words, on its own clock, as its pages show them. */
function datesText(championship: Championship): string {
  const { timeZone } = championship
  const startsAt = LocalDateTime.parse(championship.startsAt)
  const endsAt = LocalDateTime.parse(championship.endsAt)
  const whole = wholeDays({ startsAt, endsAt })
  const format = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(whole ? {} : { hour: '2-digit', minute: '2-digit' }),
  })
  const range = format.formatRange(localInstant(startsAt, timeZone), localInstant(endsAt, timeZone))
  /* Thin and narrow spaces and the en dash are not in the scoreboard type. */
  return range.replace(/[\u2009\u202f]/g, ' ').replace(/\u2013/g, '-')
}

/** Its page's name, and that it is over once it is. */
function standing(championship: Championship): string {
  const kind = text('meta.competition.overview.title')
  return championship.status === 'finished'
    ? `${kind}${dot}${text('meta.share.competition.finished')}`
    : kind
}

function competitionPicture(championship: Championship): Picture {
  const { champion } = championship
  return {
    register: 'celebration',
    kicker: standing(championship),
    headline: championship.name,
    badge:
      champion === null
        ? undefined
        : { label: text('meta.share.competition.champion'), value: champion.name },
    detail: datesText(championship),
    line: championship.venueName ?? undefined,
    signed: true,
  }
}

function sessionPicture(title: string): Picture {
  return {
    register: 'calm',
    kicker: text('meta.public.session.title'),
    headline: title,
    line: text('meta.public.session.description'),
    signed: true,
  }
}

/** What a picture says, for who cannot see it. */
function altOf(picture: Picture): string {
  return [
    picture.kicker,
    picture.headline,
    picture.badge === undefined ? undefined : `${picture.badge.label}: ${picture.badge.value}`,
    picture.detail,
    picture.line,
  ]
    .filter((part) => part !== undefined)
    .join(dot)
}

/** The picture's version: changes with anything drawn on it. */
function versionOf(picture: Picture): string {
  return createHash('sha256')
    .update(JSON.stringify([layoutVersion, picture]))
    .digest('base64url')
    .slice(0, 12)
}

/** `c`: a championship, by its id. `p`: a pelada, by its chosen address. */
type PictureKind = 'c' | 'p'

function picturePath(kind: PictureKind, key: string, picture: Picture): string {
  return `/og/${kind}/${encodeURIComponent(key)}/${versionOf(picture)}.png`
}

function imageOf(kind: PictureKind, key: string, picture: Picture): NonNullable<Preview['image']> {
  return { url: siteHref(picturePath(kind, key, picture)), alt: altOf(picture) }
}

/** The most teams named to a search engine: a table's worth. */
const teamsNamed = 32

/**
 * A published championship as schema.org data, from what its page shows:
 * its name, dates, place and teams. No person is named.
 */
function competitionData(championship: Championship, preview: Preview): StructuredData {
  const { timeZone } = championship
  const startsAt = LocalDateTime.parse(championship.startsAt)
  const endsAt = LocalDateTime.parse(championship.endsAt)
  const whole = wholeDays({ startsAt, endsAt })
  function dateOf(value: LocalDateTime): string {
    return whole ? value.slice(0, 10) : new Date(localInstant(value, timeZone)).toISOString()
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: championship.name,
    description: preview.description,
    url: siteHref(preview.path),
    ...(preview.image === undefined ? {} : { image: [preview.image.url] }),
    sport: 'https://www.wikidata.org/wiki/Q2736',
    startDate: dateOf(startsAt),
    endDate: dateOf(endsAt),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(championship.venueName === null
      ? {}
      : { location: { '@type': 'Place', name: championship.venueName } }),
    competitor: championship.teams
      .slice(0, teamsNamed)
      .map((team) => ({ '@type': 'SportsTeam', name: team.name })),
  }
}

/**
 * A championship's page from what it shows anyway, or the address it has now
 * when `address` is one it had. `undefined`: the page keeps its card.
 */
export async function competitionPage(address: string): Promise<CompetitionPage | undefined> {
  const asked = await askQuery('championship', { competition: address })
  if (asked.kind !== 'answered') return undefined
  const championship = asked.result
  if (championship.formerAddress) {
    return { kind: 'moved', address: championship.address ?? championship.competitionId }
  }
  const picture = competitionPicture(championship)
  const { champion } = championship
  const preview: Preview = {
    title: championship.name,
    description: [
      champion === null
        ? undefined
        : `${text('meta.share.competition.champion')}: ${champion.name}`,
      picture.detail,
      picture.line,
      text('meta.share.competition.description'),
    ]
      .filter((part) => part !== undefined)
      .join(dot),
    path: `/c/${championship.address ?? championship.competitionId}`,
    image: imageOf('c', championship.competitionId, picture),
  }
  return { kind: 'shown', preview: { ...preview, data: [competitionData(championship, preview)] } }
}

/**
 * Where a pelada's address leads the person asking: a member of its group
 * into the app, anyone else (a crawler too) to a page with its name alone
 * when the address is its own chosen one, and with nothing of it otherwise.
 */
export async function sessionLanding(address: string): Promise<SessionLanding> {
  const asked = await askQuery('sessionAt', { address })
  if (asked.kind !== 'answered') return { kind: 'visitor', preview: undefined }
  const landing = asked.result
  if (landing.kind === 'member') return { kind: 'member', sessionId: landing.sessionId }
  if (landing.kind === 'moved') return landing
  if (landing.title === null) return { kind: 'visitor', preview: undefined }
  return {
    kind: 'visitor',
    preview: {
      title: landing.title,
      description: text('meta.public.session.description'),
      path: `/p/${address}`,
      image: imageOf('p', address, sessionPicture(landing.title)),
    },
  }
}

/*
 * Drawn and kept per instance, by address (`{kind}/{key}/{version}.png`): an
 * address names one version for ever, so a kept picture is right for it.
 * Whether its subject is still shown is the API's to say, and a kept picture
 * is served without asking only for a minute after the API last said so: a
 * crawler fetching it again and again then costs one query a minute, and a
 * championship taken down stops being drawn within that minute.
 */
const drawn = new Map<string, { png: Promise<Uint8Array>; confirmedAt: number }>()
const keepDrawn = 64
const trustDrawnFor = 60_000

/**
 * How long the CDN in front of the server may hand a picture out without
 * asking: the longest a picture outlives what it shows being taken down.
 */
const cdnKeepsFor = 3600

/** What a picture's address shows now, as a stranger is told. */
type Found = { kind: 'shown'; picture: Picture } | { kind: 'gone' } | { kind: 'down' }

function pictureResponse(bytes: Uint8Array, current: boolean): Response {
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'content-length': String(bytes.byteLength),
      /*
       * The address names one version, so the picture never changes under it:
       * whoever holds it keeps it. An older version's address is answered
       * with the current picture (some chat apps follow no redirect for a
       * picture), briefly, since the page already names the new address.
       */
      'cache-control': current ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      ...(current ? { 'cdn-cache-control': `public, max-age=${String(cdnKeepsFor)}` } : {}),
    },
  })
}

async function pictureAt(
  kind: PictureKind,
  key: string,
  file: string,
  find: () => Promise<Found>,
): Promise<Response> {
  const asked = `${kind}/${key}/${file}`
  const kept = drawn.get(asked)
  if (kept !== undefined && Date.now() - kept.confirmedAt < trustDrawnFor) {
    return pictureResponse(await kept.png, true)
  }
  const found = await find()
  if (found.kind !== 'shown') {
    const gone = found.kind === 'gone'
    if (gone) drawn.delete(asked)
    return new Response(null, {
      status: gone ? 404 : 503,
      headers: { 'cache-control': gone ? 'public, max-age=60' : 'no-store' },
    })
  }
  const currentFile = `${versionOf(found.picture)}.png`
  const current = `${kind}/${key}/${currentFile}`
  let entry = drawn.get(current)
  if (entry === undefined) {
    const { renderPicture } = await import('./share-image')
    const png = renderPicture(found.picture)
    entry = { png, confirmedAt: Date.now() }
    drawn.set(current, entry)
    if (drawn.size > keepDrawn) drawn.delete(drawn.keys().next().value ?? current)
    png.catch(() => drawn.delete(current))
  } else {
    entry.confirmedAt = Date.now()
  }
  return pictureResponse(await entry.png, file === currentFile)
}

/** `/og/c/{id}/{version}.png`: a published championship's picture. */
export function competitionPictureResponse(id: string, file: string): Promise<Response> {
  return pictureAt('c', id, file, async () => {
    const asked = await askQuery('championship', { competition: id }, 'anyone')
    if (asked.kind !== 'answered') return { kind: asked.status === 404 ? 'gone' : 'down' }
    /* By id only: the picture's address never changes with the championship's. */
    if (asked.result.competitionId !== id) return { kind: 'gone' }
    return { kind: 'shown', picture: competitionPicture(asked.result) }
  })
}

/** `/og/p/{address}/{version}.png`: a pelada's name, from the address its organizers chose. */
export function sessionPictureResponse(address: string, file: string): Promise<Response> {
  return pictureAt('p', address, file, async () => {
    const asked = await askQuery('sessionAt', { address }, 'anyone')
    if (asked.kind !== 'answered') return { kind: asked.status === 404 ? 'gone' : 'down' }
    const landing = asked.result
    if (landing.kind !== 'visitor' || landing.title === null) return { kind: 'gone' }
    return { kind: 'shown', picture: sessionPicture(landing.title) }
  })
}
