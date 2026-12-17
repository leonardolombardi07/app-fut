import { createHash } from 'node:crypto'
import {
  LocalDateTime,
  localInstant,
  wholeDays,
  type QueryResult,
  type Session,
} from '@repo/domain'
import { defaultLocale } from '@repo/i18n'
import { formatWith } from '@/lib/format'
import { siteHref, type SharedPreview, type StructuredData } from '@/lib/head'
import { intlIn } from '@/lib/intl'
import { messageText as text } from '@/lib/messages'
import { dot } from '@/lib/punctuation'
import { ApiUnreachable, askQuery, type Asked } from '@/lib/api-link/ask'
import { cardNames, type CardName } from './cards'
import { drawing } from './cards.gen'
import { type Picture } from './share-image'

/*
 * What a link preview says when the page's own data may be said, made on the
 * web app's server for the page's head: a chat app fetches the HTML and runs
 * no script (docs/design/link-previews.md). The data comes from the API's
 * named queries (`ask.ts`): a championship's preview from what its public
 * page shows anyway (`championship`), a pelada's from `sessionAt`, which says
 * its name and nothing else, and only to a member of its group its id; a
 * pelada's screen in the app from `sessionPreview`, when and where it is and
 * nothing else (owner's decision, 2026-12-17). Server code only, imported on
 * demand.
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
type Preview = SharedPreview

/**
 * A championship's address as the server answers it: its page, the address
 * it has now, or no championship a stranger may see (kept out of search).
 */
export type CompetitionPage =
  { kind: 'shown'; preview: Preview } | { kind: 'moved'; address: string } | { kind: 'missing' }

/** A pelada's address as the API answers it for the visitor (`sessionAt`). */
export type SessionLanding =
  | { kind: 'member'; sessionId: Session['id'] }
  | { kind: 'moved'; address: string }
  /** `preview`: its name and picture, only from its own chosen address. */
  | { kind: 'visitor'; preview: Preview | undefined }

type Championship = QueryResult<'championshipOnPage'>

/** A championship's dates in words, on its own clock, as its pages show them. */
function datesText(championship: Championship): string {
  const { timeZone } = championship
  const startsAt = LocalDateTime.parse(championship.startsAt)
  const endsAt = LocalDateTime.parse(championship.endsAt)
  const whole = wholeDays({ startsAt, endsAt })
  const format = new Intl.DateTimeFormat(defaultLocale, {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(whole ? {} : { hour: '2-digit', minute: '2-digit' }),
  })
  return format.formatRange(localInstant(startsAt, timeZone), localInstant(endsAt, timeZone))
}

/** Text for the scoreboard type, which has no thin or narrow space and no en dash. */
function inScoreboardType(said: string): string {
  return said.replace(/[\u2009\u202f]/g, ' ').replace(/\u2013/g, '-')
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
    detail: inScoreboardType(datesText(championship)),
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

type SessionFacts = QueryResult<'sessionPreview'>

/**
 * A pelada as its card on the group's home says it (`SessionSummary`): the
 * weekday and time as the headline, then the date, how long it lasts and
 * where, on its group's clock (the server's is UTC).
 */
function sessionFactsText(facts: SessionFacts): { headline: string; line: string } {
  const intl = intlIn(facts.timeZone)
  const format = formatWith(intl)
  const said = intl.formatMessage(
    { id: 'session.headline' },
    { weekday: format.weekday(facts.startsAt), time: format.time(facts.startsAt) },
  )
  const headline = `${said.charAt(0).toLocaleUpperCase(defaultLocale)}${said.slice(1)}`
  const line = [
    format.date(facts.startsAt),
    facts.durationMinutes === null ? undefined : format.duration(facts.durationMinutes),
    facts.venue === null
      ? undefined
      : intl.formatMessage(
          { id: 'session.venue' },
          { venue: facts.venue.name, neighborhood: facts.venue.neighborhood },
        ),
  ]
    .filter((part) => part !== undefined)
    .join(dot)
  return { headline, line }
}

/** Calm, as the screen it opens: a day's facts, never the celebration register. */
function sessionFactsPicture({ headline, line }: { headline: string; line: string }): Picture {
  return {
    register: 'calm',
    kicker: text('meta.session.overview.title'),
    headline,
    line,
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

/**
 * The picture's version: changes with anything drawn on it, and with how it
 * is drawn (`drawing`, a hash of the templates' output that `pnpm check`
 * keeps current), so a picture whose drawing changed gets a new address.
 */
function versionOf(picture: Picture): string {
  return createHash('sha256')
    .update(JSON.stringify([drawing, picture]))
    .digest('base64url')
    .slice(0, 12)
}

/** `c`: a championship, by its id. `p`: a pelada, by its chosen address. `s`: a pelada, by its id. */
type PictureKind = 'c' | 'p' | 's'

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
 * when `address` is one it had. `undefined`: the page keeps its card. Asked as
 * anyone, as the page's body (`championshipPage`) is answered: a member's
 * fuller answer would name in the head a championship that is not published,
 * while the page itself says it is not there (C27.20).
 */
export async function competitionPage(address: string): Promise<CompetitionPage | undefined> {
  const asked = await askQuery('championshipOnPage', { competition: address }, 'anyone')
  if (asked.kind !== 'answered') return asked.status === 404 ? { kind: 'missing' } : undefined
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
      datesText(championship),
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

/** How long the app's shell waits for a pelada's facts: past it, the page keeps its card. */
const factsWithin = 1500

/**
 * A pelada's screen in the app (`/app/pelada/{id}`), for a chat app's
 * preview: when and where, asked as no one, since the same words go to
 * everyone the link is pasted for. `undefined` whenever there is nothing to
 * say or no quick answer: the shell renders in the browser, so it never
 * fails or waits long for this, and keeps the pelada's card.
 */
export async function sessionScreenPreview(sessionId: string): Promise<Preview | undefined> {
  let asked: Asked<'sessionPreview'>
  try {
    asked = await askQuery('sessionPreview', { sessionId }, 'anyone', factsWithin)
  } catch (error) {
    if (error instanceof ApiUnreachable) return undefined
    throw error
  }
  if (asked.kind !== 'answered') return undefined
  const said = sessionFactsText(asked.result)
  const picture = sessionFactsPicture(said)
  return {
    title: said.headline,
    description: said.line,
    path: `/app/pelada/${sessionId}`,
    image: imageOf('s', sessionId, picture),
  }
}

/*
 * Kept per instance, by subject (`{kind}/{key}`): its current picture, or
 * that a stranger is shown nothing of it. Whether its subject is still shown
 * is the API's to say, and what is kept is trusted only for a minute after
 * the API last said so: a crawler fetching a picture again and again, at its
 * own address or one found not to be current, then costs one query a minute,
 * and a championship taken down stops being drawn within that minute.
 *
 * An address naming a version other than the kept one may be newer than what
 * is kept: the page was rendered after a rename that this instance has not
 * heard of. It is asked about again, at most once a second for the subject: a
 * request inside that second waits it out, once, and is then answered as the
 * API says. A version found not to be the current one is remembered with the
 * entry (16 of them), so asking for it again costs nothing until the entry
 * lapses.
 */
type Kept = {
  file: string
  png: Promise<Uint8Array>
  confirmedAt: number
  /** Versions asked for since `confirmedAt` and found not to be the current one. */
  notCurrent: Set<string>
}
const drawn = new Map<string, Kept>()
const keepDrawn = 64
const hidden = new Map<string, number>()
const keepHidden = 1024
const trustFor = 60_000
const recheckAfter = 1000
const keepNotCurrent = 16

/** A picture's address ends in its version: twelve characters of base64url. */
const fileShape = /^[\w-]{12}\.png$/

/**
 * How long the CDN in front of the server may hand a picture out without
 * asking: the longest a picture outlives what it shows being taken down.
 */
const cdnKeepsFor = 3600
/** An older version's address, and an address with nothing behind it. */
const briefly = 300
const goneFor = 60

/** What a picture's address shows now, as a stranger is told. */
type Found = { kind: 'shown'; picture: Picture } | { kind: 'gone' } | { kind: 'down' }

function keep<Value>(map: Map<string, Value>, key: string, value: Value, most: number): void {
  map.delete(key)
  map.set(key, value)
  if (map.size > most) map.delete(map.keys().next().value ?? key)
}

/**
 * `current`: the version the API last said. `older`: one it was asked about
 * and is not. `unchecked`: one not asked about yet, within the second's limit
 * after the last question, so possibly newer than the kept picture.
 */
type PictureAnswer = 'current' | 'older' | 'unchecked'

function pictureResponse(bytes: Uint8Array, answer: PictureAnswer): Response {
  /*
   * The address names one version, so the picture never changes under it:
   * whoever holds it keeps it. An older version's address is answered with
   * the current picture (some chat apps follow no redirect for a picture),
   * briefly, since the page already names the new address. An unchecked one
   * gets the kept picture kept by no one: it may be the newer one's address.
   */
  const shortly = `public, max-age=${String(briefly)}`
  const caching = {
    current: {
      browser: 'public, max-age=31536000, immutable',
      cdn: `public, max-age=${String(cdnKeepsFor)}`,
    },
    older: { browser: shortly, cdn: shortly },
    unchecked: { browser: 'no-store', cdn: 'no-store' },
  }[answer]
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'content-length': String(bytes.byteLength),
      'cache-control': caching.browser,
      'cdn-cache-control': caching.cdn,
    },
  })
}

/** Nothing a stranger may see, here: said for a minute, by the CDN too. */
function goneResponse(): Response {
  const keptFor = `public, max-age=${String(goneFor)}`
  return new Response(null, {
    status: 404,
    headers: { 'cache-control': keptFor, 'cdn-cache-control': keptFor },
  })
}

/** The API is down, or the picture could not be drawn: the reader shows the text alone. */
function unavailableResponse(): Response {
  return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } })
}

async function pictureAt(
  kind: PictureKind,
  key: string,
  file: string,
  find: () => Promise<Found>,
  waited = false,
): Promise<Response> {
  /* No address of ours looks otherwise: answered without asking the API. */
  if (!fileShape.test(file)) return goneResponse()
  const subject = `${kind}/${key}`
  const now = Date.now()
  const hiddenAt = hidden.get(subject)
  if (hiddenAt !== undefined && now - hiddenAt < trustFor) return goneResponse()
  let entry = drawn.get(subject)
  const maybeNewer =
    entry !== undefined &&
    file !== entry.file &&
    !entry.notCurrent.has(file) &&
    now - entry.confirmedAt >= recheckAfter
  if (entry === undefined || maybeNewer || now - entry.confirmedAt >= trustFor) {
    const found = await find()
    if (found.kind === 'down') return unavailableResponse()
    if (found.kind === 'gone') {
      drawn.delete(subject)
      keep(hidden, subject, now, keepHidden)
      return goneResponse()
    }
    hidden.delete(subject)
    const currentFile = `${versionOf(found.picture)}.png`
    if (entry?.file === currentFile) {
      entry.confirmedAt = now
    } else {
      const { renderPicture } = await import('./share-image')
      const png = renderPicture(found.picture)
      entry = { file: currentFile, png, confirmedAt: now, notCurrent: new Set() }
      keep(drawn, subject, entry, keepDrawn)
    }
    /* Only what the API was just asked about: a version skipped by the second's limit stays unknown. */
    if (file !== entry.file && entry.notCurrent.size < keepNotCurrent) entry.notCurrent.add(file)
  }
  const answer: PictureAnswer =
    file === entry.file ? 'current' : entry.notCurrent.has(file) ? 'older' : 'unchecked'
  if (answer === 'unchecked' && !waited) {
    /* Most likely the newer one, asked for as a result comes in: wait out the second, once. */
    const left = recheckAfter - (Date.now() - entry.confirmedAt)
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, left)))
    return pictureAt(kind, key, file, find, true)
  }
  try {
    return pictureResponse(await entry.png, answer)
  } catch {
    /* Not kept: the next request draws it again. Satori names what it could not draw in the log. */
    if (drawn.get(subject) === entry) drawn.delete(subject)
    return unavailableResponse()
  }
}
/** `/og/c/{id}/{version}.png`: a published championship's picture. */
export function competitionPictureResponse(id: string, file: string): Promise<Response> {
  return pictureAt('c', id, file, async () => {
    const asked = await askQuery('championshipOnPage', { competition: id }, 'anyone')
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

/** `/og/s/{id}/{version}.png`: when and where a pelada is, by its id. */
export function sessionFactsPictureResponse(sessionId: string, file: string): Promise<Response> {
  return pictureAt('s', sessionId, file, async () => {
    const asked = await askQuery('sessionPreview', { sessionId }, 'anyone')
    if (asked.kind !== 'answered') return { kind: asked.status === 404 ? 'gone' : 'down' }
    return { kind: 'shown', picture: sessionFactsPicture(sessionFactsText(asked.result)) }
  })
}

/*
 * The share cards are files (`public/og/{card}-{hash}.png`), served before
 * any route. When a card is drawn again its file gets a new name and the old
 * one is gone, but a page a chat app keeps may still name it, and Facebook,
 * LinkedIn or Discord fetch it again later: that address reaches this route,
 * which answers with the card as it is now, drawn once per instance. No
 * redirect, which some readers do not follow for a picture.
 */
const oldCard = /^([a-z]+)-[0-9a-f]{8}\.png$/
const cardsDrawn = new Map<CardName, Promise<Uint8Array>>()

/** `/og/{card}-{hash}.png` whose file is gone: the card it was, as it is now. */
export async function oldCardResponse(file: string): Promise<Response> {
  const name = cardNames.find((card) => card === oldCard.exec(file)?.[1])
  if (name === undefined) return goneResponse()
  let png = cardsDrawn.get(name)
  if (png === undefined) {
    const [{ renderPicture }, { cardPicture }] = await Promise.all([
      import('./share-image'),
      import('./card-picture'),
    ])
    png = renderPicture(cardPicture(name))
    cardsDrawn.set(name, png)
  }
  try {
    return pictureResponse(await png, 'older')
  } catch {
    cardsDrawn.delete(name)
    return unavailableResponse()
  }
}
