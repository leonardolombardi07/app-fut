import type { Moved } from './signals'

/*
 * A socket is trusted only on evidence (docs/design/data-loading.md section
 * 17, "A deaf socket"). While the vendor's socket is open the poll slows to
 * its fallback; a socket that subscribed but hears nothing (a vendor key
 * refused, publishes timing out) would leave every page a minute behind, or a
 * whole turn on a page at rest, and nothing on the page would notice. So each
 * slow poll is compared with what the socket told: a move the poll names that
 * the socket has not told within `socketGraceMs` makes it deaf, and the poll
 * goes back to its fast pace until the socket tells something again. Being
 * wrong costs only a fast poll.
 */

/** How long the socket may still be on its way with a move the poll already found. */
export const socketGraceMs = 5_000

/**
 * The moves of a poll answer the socket should have told and has not: those
 * after `coveredAfter` (the feed's head once the socket was known to cover it
 * end to end; anything earlier moved while it was not listening) above the
 * highest version the socket told of that subject.
 */
export function untoldBySocket(
  moved: readonly Moved[],
  told: ReadonlyMap<string, number>,
  coveredAfter: number,
): Moved[] {
  return moved.filter(
    (one) => one.version > coveredAfter && (told.get(one.subject) ?? -1) < one.version,
  )
}
