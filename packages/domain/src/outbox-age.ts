/*
 * How long a tap may wait on a device to be sent (owner, 2026-12-12). A device
 * that stayed offline for a month should not land a goal or a presence nobody
 * remembers tapping: past this age the outbox stops sending it and shows it as
 * not sent, and the person sends it again or lets it go. The server remembers
 * command ids for ever, so the rule lives here, on the device's side.
 */

/** Thirty days: a waiting command older than this is not sent. */
export const notSentAfterMs = 30 * 24 * 60 * 60 * 1000

/**
 * Whether a waiting command made at `madeAt` is too old to send at `nowMs`,
 * counted from when it was made (never from its last try). A `madeAt` ahead
 * of the clock (the device's clock moved back) is not old.
 */
export function tooOldToSend(madeAt: number, nowMs: number): boolean {
  return nowMs - madeAt > notSentAfterMs
}
