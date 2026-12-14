import { z } from 'zod'
import { ErasureId, Instant } from './ids'
import { PlayerCode } from './player'

/*
 * A person asks to have their data erased (C27.14, docs/design/notes/erasure.md;
 * the owner's decision 65 of 2026-12-13). The request is asked for in the app
 * with a fresh sign-in, and waits out a grace: at once the person is signed
 * out everywhere and hidden (their Players read as unlinked, nobody finds
 * them by their code); signing in again within the grace cancels it, with
 * everything as it was; only past it does the irreversible part run.
 */

/** Days a request waits before the irreversible part may run (decision 65 A). */
export const erasureGraceDays = 7

/** How recent a sign-in must be to ask: a session left open on someone else's phone is not enough (65 B). */
export const freshSignInMinutes = 10

/** A request while it waits: kept on the Person, the person's alone to read. */
export const ErasureRequest = z.object({
  id: ErasureId,
  askedAt: Instant,
  /** From when the irreversible part may run: `askedAt` and the grace. */
  dueAt: Instant,
  /** Their code, held aside: nobody finds them by it while it waits, and a cancel gives it back. */
  code: PlayerCode.optional(),
})
export type ErasureRequest = z.infer<typeof ErasureRequest>

const dayMs = 24 * 60 * 60 * 1000
const minuteMs = 60 * 1000

/** When a request asked at `askedAt` may be carried out. */
export function erasureDueAt(askedAt: Instant): Instant {
  return Instant.parse(new Date(Date.parse(askedAt) + erasureGraceDays * dayMs).toISOString())
}

/**
 * Whether a session that signed in at `signedInAt` may ask now. Sessions are
 * never extended, so a session's start is when its person last proved who
 * they are. A start a little ahead of the clock (another server's) counts.
 */
export function mayAskErasure(signedInAt: Instant, now: Instant): boolean {
  const age = Date.parse(now) - Date.parse(signedInAt)
  return age >= -minuteMs && age <= freshSignInMinutes * minuteMs
}

/** An organizer of a group, as the rule below needs it. */
export type OrganizerFact = { groupId: string; playerId: string }

/**
 * The groups that would be left with nobody in charge if this person left:
 * every organizer there is one of their own Players (`selves`). They hand
 * each over or delete it before asking (decision 65 C), sorted.
 */
export function soleOrganizerGroups(
  selves: ReadonlySet<string>,
  organizers: readonly OrganizerFact[],
): string[] {
  const theirs = new Set<string>()
  const others = new Set<string>()
  for (const organizer of organizers) {
    if (selves.has(organizer.playerId)) theirs.add(organizer.groupId)
    else others.add(organizer.groupId)
  }
  return [...theirs].filter((group) => !others.has(group)).sort()
}
