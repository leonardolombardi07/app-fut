import { z } from 'zod'

/*
 * Why a conflict was refused (C30.8), beside the code and the English message
 * the API always sent. A closed vocabulary with one parameter, the kind of
 * thing it is about, so a screen can say what happened in plain words.
 *
 * The kind answers one question: would reloading what is on screen help?
 * `stale`: what the person saw is out of date (someone changed it, decided it,
 * removed it, closed it or it was already sent); the client reloads.
 * `refused`: a rule says no and what is on screen is right, so the named
 * answers and history pages are not asked again (the held subjects are read
 * again after any failure). A reason is `refused` only where no named
 * answer or history page on the screen that sent it can be out of date (a
 * table, the caixa's pages): the subjects it holds are read again anyway.
 * When unsure, a reason is `stale`: a needless reload is what every conflict
 * did before, while a wrong `refused` would leave an out-of-date screen.
 */

/**
 * Each conflict reason and its kind. Add-only once released: a reason is never
 * renamed or removed, and its kind never changes. A state reached by someone
 * else's act (closed, full, over, started) is `stale`: the screen showed it
 * open, so the reload is what lets it show the truth.
 */
export const conflictReasons = {
  /** Someone changed it since this screen showed it. */
  changed: 'stale',
  /** Someone else already decided or answered it (a claim, a request, a kick). */
  alreadyDone: 'stale',
  /** It was removed meanwhile (discarded, deleted, taken down, left). */
  gone: 'stale',
  /** It was already sent: a command sent again after an answer that never came. */
  alreadySaved: 'stale',
  /** It no longer takes this (a call, a poll, an invitation, registration). */
  closed: 'stale',
  /** No room left: a full call, or a limit reached. */
  full: 'stale',
  /** It has finished. */
  over: 'stale',
  /** It has begun: what is only done before it starts no longer is. */
  started: 'stale',
  /** The day was cancelled. */
  cancelled: 'stale',
  /** It is so already (already in the group, already invited, already has a poll). */
  already: 'stale',
  /** Not yet: something must happen first. */
  notYet: 'stale',
  /** Taken by something else (a court at that time, an address, a code). */
  inUse: 'stale',
  /** Other things still point at it (days, games, bookings, prices), so it stays. */
  stillUsed: 'refused',
  /** At least one must stay (an organizer, a court, a usual day). */
  lastOne: 'refused',
  /** Games were played: what they counted stays. */
  played: 'stale',
  /** Money still counts for it: it is reversed in the caixa first. */
  moneyFirst: 'stale',
  /** A person's profile is linked to it, or is not. */
  linked: 'refused',
  /** Both players were there on one day: that day is corrected before they are merged. */
  sameDay: 'refused',
  /** They declined an invitation not long ago: asking again waits. */
  declinedRecently: 'refused',
  /** A game is still being played: it ends before the day does. */
  matchOpen: 'refused',
  /** The player is on a team: they leave it first. */
  onTeam: 'refused',
  /** A side has nobody yet: a game starts with people on both. */
  needsPlayers: 'refused',
  /** Not in the state it is in now. */
  notNow: 'stale',
  /** Nothing was done this time: trying again may work. */
  retry: 'refused',
} as const satisfies Record<string, RefusalKind>

export type RefusalKind = 'stale' | 'refused'
export type ConflictReason = keyof typeof conflictReasons

/** What a reason is about, when the words depend on it. Add-only. */
export const refusalSubjects = [
  'session',
  'match',
  'competition',
  'call',
  'poll',
  'invitation',
  'claim',
  'payment',
  'court',
  'venue',
  'group',
  'team',
  'player',
  'organizer',
  'manager',
  'usualDay',
  'erasure',
  'account',
  'booking',
  'balance',
  'reversal',
  'courtSplit',
] as const
export type RefusalSubject = (typeof refusalSubjects)[number]

/** A reason as a handler names it: typed, closed. */
export type Reason = { id: ConflictReason; subject?: RefusalSubject }

/**
 * A reason on the wire. Strings, not the closed lists: a newer API may name a
 * reason or subject an older build does not know, and that must never make
 * the refusal unreadable (`kind` still says whether to reload). An unknown
 * `kind` drops the whole reason (`ApiError`), leaving the code as before.
 */
export const RefusalReason = z.object({
  id: z.string(),
  kind: z.enum(['stale', 'refused']),
  subject: z.string().optional(),
})
export type RefusalReason = z.infer<typeof RefusalReason>

/** The reason as the API sends it. */
export function reasonOnWire(reason: Reason): RefusalReason {
  return {
    id: reason.id,
    kind: conflictReasons[reason.id],
    ...(reason.subject === undefined ? {} : { subject: reason.subject }),
  }
}

/**
 * A reason this build knows, from what the API sent. One it does not know
 * falls back by its kind: a rule's refusal says so plainly (`notNow`), never
 * that something changed; a stale one leaves the code's own words.
 */
export function knownReason(reason: RefusalReason | undefined): Reason | undefined {
  if (reason === undefined) return undefined
  if (!isConflictReason(reason.id)) return reason.kind === 'refused' ? { id: 'notNow' } : undefined
  const subject = refusalSubjects.find((known) => known === reason.subject)
  return { id: reason.id, ...(subject === undefined ? {} : { subject }) }
}

function isConflictReason(id: string): id is ConflictReason {
  return Object.hasOwn(conflictReasons, id)
}
