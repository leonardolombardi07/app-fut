import { createHash } from 'node:crypto'
import {
  LocalDateTime,
  localInstant,
  wholeDays,
  type QueryResult,
  type Session,
} from '@repo/domain'
import { siteHref, type SharedPreview } from '@/lib/head'
import { messageText as text } from '@/lib/messages'
import { dot } from '@/lib/punctuation'
import { askQuery } from '@/lib/api-link/ask'
import { type ShareCard } from './share-image'

/*
 * What a link preview says, made on the web app's server for the page's
 * head: a chat app fetches the HTML and runs no script. The data comes from
 * the API's named queries, asked as the visitor (`ask.ts`): a championship's
 * preview from what its public page shows anyway (`championship`), a
 * pelada's from `sessionAt`, which says its name and nothing else, and only
 * to a member of its group its id. Server code only, imported on demand.
 *
 * When the API cannot be reached the page fails (`ApiUnreachable`) rather
 * than hang; when it answers without a result (not found, limited, down for
 * a migration) the page keeps the generic preview.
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
  | { kind: 'visitor'; title: string | undefined }

type Championship = QueryResult<'championship'>

/** Bumped when the picture's layout changes, so every championship gets a new image address. */
const layoutVersion = 1

/**
 * Drawn and kept per instance, by address (`{id}/{version}.png`): an address
 * names one version for ever, so a kept picture is right for it. Whether the
 * championship is still shown is the API's to say, and a kept picture is
 * served without asking only for a minute after the API last said so: a
 * crawler fetching it again and again then costs one query a minute, and a
 * championship taken down stops being drawn within that minute.
 */
const drawn = new Map<string, { png: Promise<Uint8Array>; confirmedAt: number }>()
const keepDrawn = 64
const trustDrawnFor = 60_000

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
  /* Thin and narrow spaces are not in the scoreboard type. */
  return range.replace(/[\u2009\u202f]/g, ' ')
}

function cardOf(championship: Championship): ShareCard {
  return {
    name: championship.name,
    dates: datesText(championship),
    place: championship.venueName ?? undefined,
  }
}

/** The picture's version: changes with anything drawn on it. */
function versionOf(card: ShareCard): string {
  return createHash('sha256')
    .update(JSON.stringify([layoutVersion, card]))
    .digest('base64url')
    .slice(0, 12)
}

/**
 * A championship's page from what it shows anyway, or the address it has now
 * when `address` is one it had. `undefined`: the generic preview.
 */
export async function competitionPage(address: string): Promise<CompetitionPage | undefined> {
  const asked = await askQuery('championship', { competition: address })
  if (asked.kind !== 'answered') return undefined
  const championship = asked.result
  if (championship.formerAddress) {
    return { kind: 'moved', address: championship.address ?? championship.competitionId }
  }
  const card = cardOf(championship)
  const name = text('app.name')
  const preview: Preview = {
    title: `${championship.name}${dot}${name}`,
    description: [card.dates, card.place, text('meta.share.competition.description')]
      .filter((part) => part !== undefined)
      .join(dot),
    path: `/c/${championship.address ?? championship.competitionId}`,
    image: {
      url: siteHref(
        `/og/c/${encodeURIComponent(championship.competitionId)}/${versionOf(card)}.png`,
      ),
      width: 1200,
      height: 630,
      alt: championship.name,
    },
  }
  return { kind: 'shown', preview }
}

/**
 * Where a pelada's address leads the person asking: a member of its group
 * into the app, anyone else (a crawler too) to a page with its name alone
 * when the address is its own chosen one, and with nothing of it otherwise.
 */
export async function sessionLanding(address: string): Promise<SessionLanding> {
  const asked = await askQuery('sessionAt', { address })
  if (asked.kind !== 'answered') return { kind: 'visitor', title: undefined }
  const landing = asked.result
  if (landing.kind === 'visitor') return { kind: 'visitor', title: landing.title ?? undefined }
  if (landing.kind === 'member') return { kind: 'member', sessionId: landing.sessionId }
  return landing
}

function pictureResponse(bytes: Uint8Array): Response {
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'content-length': String(bytes.byteLength),
      /* The address names one version, so the picture never changes under it. */
      'cache-control': 'public, max-age=31536000, immutable',
    },
  })
}

/** `/og/c/{id}/{version}.png`: the picture, or where its current version is. */
export async function shareImageResponse(id: string, file: string): Promise<Response> {
  const key = `${id}/${file}`
  const kept = drawn.get(key)
  if (kept !== undefined && Date.now() - kept.confirmedAt < trustDrawnFor) {
    return pictureResponse(await kept.png)
  }
  const asked = await askQuery('championship', { competition: id })
  /* By id only: the picture's address never changes with the championship's. */
  if (asked.kind !== 'answered' || asked.result.competitionId !== id) {
    const gone = asked.kind === 'answered' || asked.status === 404
    if (gone) drawn.delete(key)
    return new Response(null, {
      status: gone ? 404 : 503,
      headers: { 'cache-control': gone ? 'public, max-age=60' : 'no-store' },
    })
  }
  const found = cardOf(asked.result)
  const version = versionOf(found)
  if (file !== `${version}.png`) {
    /* An older version: the championship was renamed or moved. Send the current one. */
    return new Response(null, {
      status: 302,
      headers: {
        location: `/og/c/${encodeURIComponent(id)}/${version}.png`,
        'cache-control': 'public, max-age=300',
      },
    })
  }
  let entry = drawn.get(key)
  if (entry === undefined) {
    const { renderShareImage } = await import('./share-image')
    const png = renderShareImage(found)
    entry = { png, confirmedAt: Date.now() }
    drawn.set(key, entry)
    if (drawn.size > keepDrawn) drawn.delete(drawn.keys().next().value ?? key)
    png.catch(() => drawn.delete(key))
  } else {
    entry.confirmedAt = Date.now()
  }
  return pictureResponse(await entry.png)
}
