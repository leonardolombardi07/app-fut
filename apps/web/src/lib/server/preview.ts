import {
  datesOf,
  localInstant,
  rowAt,
  wholeDays,
  type Competition,
  type ResourceName,
  type Row,
  type Session,
} from '@repo/domain'
import { createHash } from 'node:crypto'
import { siteHref, type SharedPreview } from '@/lib/head'
import { messageText as text } from '@/lib/messages'
import { dot } from '@/lib/punctuation'
import { type Visible } from './public-view'
import { actorOf } from './session'
import { NotConfigured } from './sql'
import { read } from './store'
import { type ShareCard } from './share-image'

/*
 * What a link preview says, made on the server for the page's head: a chat
 * app fetches the HTML and runs no script. A championship's preview is built
 * from what its public page shows anyway (`public-view.ts`); a pelada's says
 * its name and nothing else, and only a member of its group learns its id.
 */

/** The text and picture of one page's preview, ready to place in the head. */
export type Preview = SharedPreview

/** A championship's address as the server answers it: its page, or the address it has now. */
export type CompetitionPage =
  { kind: 'shown'; preview: Preview } | { kind: 'moved'; address: string }

/**
 * A pelada's address as the server answers it: who may open it, and what
 * anyone may see. Only its own chosen address shows a stranger its name: an
 * id, an unknown address and one the caller may not open answer alike.
 */
export type SessionLanding =
  | { kind: 'member'; sessionId: Session['id'] }
  | { kind: 'moved'; address: string }
  | { kind: 'visitor'; title: string | undefined }

/** Bumped when the picture's layout changes, so every championship gets a new image address. */
const layoutVersion = 1

/** Drawn and kept per instance; a picture's address names one version for ever. */
const drawn = new Map<string, Promise<Uint8Array>>()
const keepDrawn = 64

/** Reads the store as a visitor without a session sees it, or `undefined` without a store. */
async function readVisible<Result>(
  work: (visible: Visible) => Result,
): Promise<Result | undefined> {
  try {
    const { visibleRows } = await import('@repo/mocks')
    const { result } = await read((_backend, db) => {
      function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
        return visibleRows(db, name)
      }
      return work(visible)
    })
    return result
  } catch (error) {
    /* The prototype's deployment has no store: its pages keep the generic preview. */
    if (error instanceof NotConfigured) return undefined
    throw error
  }
}

/** A championship's dates in words, on its own clock, as its pages show them. */
function datesText(competition: Competition): string {
  const { timeZone } = competition
  const whole = wholeDays(datesOf(competition))
  const format = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(whole ? {} : { hour: '2-digit', minute: '2-digit' }),
  })
  const range = format.formatRange(
    localInstant(competition.startsAt, timeZone),
    localInstant(competition.endsAt, timeZone),
  )
  /* Thin and narrow spaces are not in the scoreboard type. */
  return range.replace(/[\u2009\u202f]/g, ' ')
}

function cardOf(competition: Competition, visible: Visible): ShareCard {
  const venue =
    competition.venueId === undefined
      ? undefined
      : visible('venues').find((row) => row.id === competition.venueId)
  return { name: competition.name, dates: datesText(competition), place: venue?.name }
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
  return await readVisible((visible): CompetitionPage | undefined => {
    const at = rowAt(visible('competitions'), address)
    if (at === undefined) return undefined
    const competition = at.row
    if (at.by === 'former') return { kind: 'moved', address: competition.slug ?? competition.id }
    const card = cardOf(competition, visible)
    const name = text('app.name')
    const preview: Preview = {
      title: `${competition.name}${dot}${name}`,
      description: [card.dates, card.place, text('meta.share.competition.description')]
        .filter((part) => part !== undefined)
        .join(dot),
      path: `/c/${competition.slug ?? competition.id}`,
      image: {
        url: siteHref(`/og/c/${encodeURIComponent(competition.id)}/${versionOf(card)}.png`),
        width: 1200,
        height: 630,
        alt: competition.name,
      },
    }
    return { kind: 'shown', preview }
  })
}

/**
 * Where a pelada's address leads the person asking: a member of its group
 * into the app, anyone else (a crawler too) to a page with its name alone
 * when the address is its own chosen one, and with nothing of it otherwise.
 */
export async function sessionLanding(request: Request, address: string): Promise<SessionLanding> {
  let actor: string | null
  try {
    actor = await actorOf(request)
  } catch (error) {
    if (error instanceof NotConfigured) return { kind: 'visitor', title: undefined }
    throw error
  }
  const landing = await readVisible((visible): SessionLanding | undefined => {
    const at = rowAt(visible('sessions'), address)
    if (at === undefined) return undefined
    const session = at.row
    const member =
      actor !== null &&
      visible('memberships').some(
        (row) => row.groupId === session.groupId && row.playerId === actor,
      )
    if (member) return { kind: 'member', sessionId: session.id }
    /*
     * A stranger learns neither the id nor, from an id, the name: an address
     * it had leads on only to the one it has now.
     */
    if (at.by === 'former' && session.slug !== undefined) {
      return { kind: 'moved', address: session.slug }
    }
    return { kind: 'visitor', title: at.by === 'slug' ? session.name : undefined }
  })
  return landing ?? { kind: 'visitor', title: undefined }
}

/** `/og/c/{id}/{version}.png`: the picture, or where its current version is. */
export async function shareImageResponse(id: string, file: string): Promise<Response> {
  const found = await readVisible((visible) => {
    /* By id only: the picture's address never changes with the championship's. */
    const competition = visible('competitions').find((row) => row.id === id)
    return competition === undefined ? undefined : cardOf(competition, visible)
  })
  if (found === undefined) {
    return new Response(null, { status: 404, headers: { 'cache-control': 'public, max-age=60' } })
  }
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
  const key = `${id}/${version}`
  let png = drawn.get(key)
  if (png === undefined) {
    const { renderShareImage } = await import('./share-image')
    png = renderShareImage(found)
    drawn.set(key, png)
    if (drawn.size > keepDrawn) drawn.delete(drawn.keys().next().value ?? key)
    png.catch(() => drawn.delete(key))
  }
  const bytes = await png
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
