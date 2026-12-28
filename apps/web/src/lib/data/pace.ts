import type { Match, Session } from '@repo/domain'

/*
 * Whether this page is in use, which sets how often it may ask the server on
 * a timer (docs/design/data-loading.md section 17, "A page at rest"). Every
 * such ask is a database query, and the database sleeps only after five
 * minutes with none: a tab left open and untouched must not keep it awake.
 *
 * In use is touched in the last `restAfter`, or showing a day or a
 * championship that is being played: a screen on a table at the court is
 * followed by people who never touch it. Anything else is at rest, until the
 * first touch, which is told at once (`onReturn`).
 */

/** How long after the last touch a page is still in use. */
export const restAfter = 5 * 60_000

/**
 * How often a page at rest asks. The turns are the clock's, the same on every
 * device, so pages of different people wake the database once together and
 * not each at its own time. A socket's token is renewed on the same turns
 * (`live-socket.ts`), so this stays under the token's 15 minutes with room
 * for `spread` and the renewal's own ask.
 */
const restEvery = 13 * 60_000
/** Each page asks a little after the turn, so they do not all ask in the same second. */
const spread = Math.random() * 15_000

const hour = 60 * 60_000
/** Play is looked for from this long before it is meant to start. */
const beforeStart = hour
/** The longest play counts as on after its start: one nobody ended does not count for ever. */
const afterStart = 6 * hour
/** After a game ends, the next one may have no time set. */
const afterEnd = hour

/** The turn a moment falls in: a page at rest asks once in each. */
export function restTurn(at: number): number {
  return Math.floor((at - spread) / restEvery)
}

/** How long until the next turn. */
export function untilRestTurn(now: number): number {
  return (restTurn(now) + 1) * restEvery + spread - now
}

let touchedAt = Date.now()
const returnListeners = new Set<() => void>()
const playLookers = new Set<() => boolean>()

function around(start: string | undefined, now: number): boolean {
  if (start === undefined) return false
  const from = Date.parse(start)
  return now >= from - beforeStart && now <= from + afterStart
}

/** Whether a day is being played, or about to be, by its own row. */
export function dayOn(day: Pick<Session, 'status' | 'startsAt'>, now: number): boolean {
  return (day.status === 'live' || day.status === 'scheduled') && around(day.startsAt, now)
}

/** Whether a game is being played, is about to be, or ended a moment ago. */
export function gameOn(
  game: Pick<Match, 'status' | 'scheduledAt' | 'startedAt' | 'endedAt'>,
  now: number,
): boolean {
  if (game.status === 'discarded') return false
  if (game.status === 'finished') {
    return game.endedAt !== undefined && now <= Date.parse(game.endedAt) + afterEnd
  }
  return around(game.startedAt ?? game.scheduledAt, now)
}

/** Who holds rows says whether play is on in what this page shows (`store.ts`, `named-queries.ts`). */
export function watchPlay(looker: () => boolean): void {
  playLookers.add(looker)
}

/** Whether this page is in use: touched lately, or showing play. */
export function inUse(): boolean {
  if (Date.now() - touchedAt < restAfter) return true
  for (const looker of playLookers) if (looker()) return true
  return false
}

/** Told at the first touch after `restAfter` with none; not for a tab coming back on screen, which tells itself. */
export function onReturn(listener: () => void): void {
  returnListeners.add(listener)
}

function touched(): void {
  const away = Date.now() - touchedAt >= restAfter
  touchedAt = Date.now()
  if (!away) return
  for (const listener of returnListeners) listener()
}

let pointerAt = ''

/** A browser sends moves for a pointer that stands still when the page changes under it: those touch nothing. */
function pointerMoved(event: PointerEvent): void {
  const at = `${String(event.screenX)},${String(event.screenY)}`
  if (at === pointerAt) return
  const first = pointerAt === ''
  pointerAt = at
  if (!first) touched()
}

let watching = false

/** Start noticing touches; safe to call many times, and before `visibilitychange` has other listeners. */
export function watchTouches(): void {
  if (watching) return
  watching = true
  const options = { capture: true, passive: true }
  for (const name of ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const) {
    window.addEventListener(name, touched, options)
  }
  window.addEventListener('pointermove', pointerMoved, options)
  window.addEventListener('focus', touched)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) touchedAt = Date.now()
  })
}
