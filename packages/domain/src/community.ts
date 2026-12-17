import { z } from 'zod'
import {
  AvailabilityId,
  CompetitionId,
  GroupId,
  Instant,
  OpenCallId,
  PersonId,
  PlayerId,
  PollId,
  SessionId,
  TeamId,
} from './ids'
import { BestOf, bestOfServed, BestShown, bestOfWinner, RankedBallot, Voices } from './best-of'
import { Centavos } from './money'
import { EntryRule } from './trust'

const pollBase = {
  id: PollId,
  sessionId: SessionId,
  status: z.enum(['open', 'closed']),
  /**
   * When it closes by itself, set when it opens (`pollClosesAtOnOpen`): 48
   * hours after the later of the day's end and its finish. Absent on a poll
   * opened before it was stored: its deadline is derived from the day
   * (`pollClosesAt`). Row shape 10.
   */
  closesAt: Instant.optional(),
}

/** A single choice: who scored the best goal. */
export const PollVote = z.object({ voterId: PlayerId, choiceId: PlayerId })
export type PollVote = z.infer<typeof PollVote>

/** How many votes one choice got. */
export const PollTally = z.object({ choiceId: PlayerId, votes: z.number().int().positive() })
export type PollTally = z.infer<typeof PollTally>

/**
 * In-app polls after a session. `bestPlayer` is "melhores da pelada", a ranked
 * vote combined by `bestOf`; `bestGoal` is one choice per voter.
 */
export const Poll = z.discriminatedUnion('kind', [
  z.object({
    ...pollBase,
    kind: z.literal('bestPlayer'),
    /**
     * Every ballot where it is stored; to a reader only their own (`pollAsRead`).
     * Absent where stored on a poll that keeps its ballots as rows (`ballot.ts`,
     * row shape 16): every reader is sent the array, folded from the rows.
     */
    ballots: z.array(RankedBallot).optional(),
    /**
     * What every ballot adds up to, computed by the server for the reader;
     * never stored. `shown` is what of it the reader may see (`bestShown`);
     * `best` is that for the web app of f849ab12 (`bestOfBefore`). Still sent:
     * the release that reads shape 14 parses it as required, and its pages are
     * served by the next API (docs/backend.md, version skew). Optional from
     * C27.25, so the release after it may stop sending it.
     */
    result: z.object({ shown: BestShown, best: BestOf.optional() }).optional(),
    /**
     * How it was counted, fixed when it closed (decision 68): the group's
     * organizers then (`voicesAt`), never changed by a role changed later.
     * Absent while open, and on a vote closed before the release that writes
     * it: counted with two voices. Row shape 14.
     */
    voices: Voices.optional(),
  }),
  z.object({
    ...pollBase,
    kind: z.literal('bestGoal'),
    /**
     * Every vote where it is stored; to a reader only their own (`pollAsRead`).
     * Absent where stored on a poll that keeps them as rows, as `ballots`.
     */
    votes: z.array(PollVote).optional(),
    /** What every vote adds up to, computed by the server for the reader; never stored. */
    result: z.object({ tally: z.array(PollTally) }).optional(),
  }),
])
export type Poll = z.infer<typeof Poll>
export type BestPlayerPoll = Extract<Poll, { kind: 'bestPlayer' }>

/** Votes per choice, most voted first. One vote per voter: the last one counts. */
export function tallyVotes(votes: readonly PollVote[]): PollTally[] {
  const latest = new Map<PlayerId, PlayerId>()
  for (const vote of votes) latest.set(vote.voterId, vote.choiceId)
  const counts = new Map<PlayerId, number>()
  for (const choiceId of latest.values()) counts.set(choiceId, (counts.get(choiceId) ?? 0) + 1)
  return [...counts]
    .map(([choiceId, votes]) => ({ choiceId, votes }))
    .sort((a, b) => b.votes - a.votes || a.choiceId.localeCompare(b.choiceId))
}

/**
 * A best-goal poll's votes per choice as the reader has it: the server's
 * projection when the row carries one (its votes then hold only the reader's
 * own), else counted from the votes, which are then all of them.
 */
export function tallyPoll(poll: {
  votes?: readonly PollVote[] | undefined
  result?: { tally: readonly PollTally[] } | undefined
}): PollTally[] {
  return poll.result === undefined ? tallyVotes(poll.votes ?? []) : [...poll.result.tally]
}

/**
 * Who a closed poll crowned. A tie at the top or no votes crowns nobody: a
 * winner is never picked by an arbitrary order.
 */
export function pollWinner(poll: Poll): PlayerId | null {
  if (poll.status !== 'closed') return null
  if (poll.kind === 'bestPlayer') {
    return bestOfWinner(bestOfServed(poll, poll.voices ?? 'two').standings)
  }
  const [first, second] = tallyPoll(poll)
  if (first === undefined) return null
  return second?.votes === first.votes ? null : first.choiceId
}

/** Whether someone has answered a poll. */
export function hasVoted(poll: Poll, voterId: PlayerId): boolean {
  return poll.kind === 'bestPlayer'
    ? (poll.ballots ?? []).some((ballot) => ballot.voterId === voterId)
    : (poll.votes ?? []).some((vote) => vote.voterId === voterId)
}

/** What a player call asks for. */
export const CallRole = z.enum(['goalkeeper', 'outfield'])
export type CallRole = z.infer<typeof CallRole>

/**
 * Someone on a call for players. `pending` is a player asking, which the
 * organizer answers; `invited` is the group asking, which the player answers.
 * `withdrawn` is a request or a booked place taken back, by either side: the spot
 * opens again.
 */
export const PlayerApplication = z.object({
  playerId: PlayerId,
  status: z.enum(['pending', 'invited', 'accepted', 'declined', 'withdrawn']),
  at: Instant,
  /** The organizer who asked, when the group asked first. */
  invitedBy: PlayerId.optional(),
  /**
   * A goalkeeper's price, when it differs from what the call pays: one
   * counter-offer, fixed once sent. The organizer approves that number or
   * declines; there is no haggling back and forth.
   */
  asks: Centavos.optional(),
})
export type PlayerApplication = z.infer<typeof PlayerApplication>

/** What a call for a session pays someone on it: their own price, else the offer. */
export function agreedPrice(
  call: { pays?: Centavos | undefined },
  application: { asks?: Centavos | undefined },
): Centavos | undefined {
  return application.asks ?? call.pays
}

/** Whether a call takes a price from whoever answers it: only a session's goalkeeper is hired. */
export function takesPrice(call: { kind: string; role?: CallRole }): boolean {
  return call.kind === 'session' && call.role === 'goalkeeper'
}

/** A captain entering a team of their own into a championship. */
export const TeamApplication = z.object({
  /** The captain, who answers for the team and is checked against the policy. */
  playerId: PlayerId,
  /** As long as a team's name may be, since accepting makes it one. */
  teamName: z.string().trim().min(1).max(24),
  status: z.enum(['pending', 'accepted', 'declined']),
  at: Instant,
})
export type TeamApplication = z.infer<typeof TeamApplication>

/** A short word from the organizer or the player: the level, what to bring. */
export const PostNote = z.string().trim().min(1).max(280)

const callBase = {
  id: OpenCallId,
  /** The group whose organizers answer the call. */
  groupId: GroupId,
  policy: EntryRule,
  status: z.enum(['open', 'filled', 'closed']),
  openedAt: Instant,
  note: PostNote.optional(),
  spots: z.number().int().positive(),
}

/**
 * A group asks the network to fill a gap: a player for one session, a player
 * for one of its championship teams, or whole teams for a championship.
 * Applicants are checked against the call's own entry policy. Outsiders see
 * only what the call is about, never the group behind it.
 *
 * The schema is the call as stored: its `applications` are absent on a call
 * that keeps them as rows of their own (`call-application.ts`, row shape
 * 17). Every reader is handed the call with them folded in, the array always
 * there (`OpenCall`, the type), as a build before shape 17 requires.
 */
export const OpenCall = z.discriminatedUnion('kind', [
  z.object({
    ...callBase,
    kind: z.literal('session'),
    sessionId: SessionId,
    role: CallRole,
    /** What the group pays a hired goalkeeper, when it does. */
    pays: Centavos.optional(),
    applications: z.array(PlayerApplication).optional(),
  }),
  z.object({
    ...callBase,
    kind: z.literal('competitionTeam'),
    competitionId: CompetitionId,
    teamId: TeamId,
    role: CallRole,
    applications: z.array(PlayerApplication).optional(),
  }),
  z.object({
    ...callBase,
    kind: z.literal('competitionEntry'),
    competitionId: CompetitionId,
    applications: z.array(TeamApplication).optional(),
  }),
])
/** A call as stored: its applications in its array, or absent when it keeps them as rows. */
export type StoredCall = z.infer<typeof OpenCall>
/** A call as every reader holds it: its applications in its array, folded in from rows if need be. */
export type OpenCall = StoredCall extends infer Call
  ? Call extends { kind: 'competitionEntry' }
    ? Omit<Call, 'applications'> & { applications: TeamApplication[] }
    : Omit<Call, 'applications'> & { applications: PlayerApplication[] }
  : never
export type PlayerCall = Extract<OpenCall, { kind: 'session' | 'competitionTeam' }>
export type CallKind = OpenCall['kind']

export function isPlayerCall(call: OpenCall): call is PlayerCall {
  return call.kind !== 'competitionEntry'
}

export function spotsLeft(call: {
  spots: number
  applications: readonly { status: string }[]
}): number {
  const accepted = call.applications.filter((application) => application.status === 'accepted')
  return Math.max(0, call.spots - accepted.length)
}

/** Whose move it is on one application: the organizer's, the player's, or nobody's. */
export function awaiting(application: { status: string }): 'group' | 'player' | null {
  if (application.status === 'pending') return 'group'
  if (application.status === 'invited') return 'player'
  return null
}

/** A part of the day someone is free to play. */
export const DayPeriod = z.enum(['morning', 'afternoon', 'evening'])
export type DayPeriod = z.infer<typeof DayPeriod>

/**
 * A player tells the network they are free to play. Besides a code they hand
 * over (`reachOf`), it is the only way an organizer finds someone outside their
 * groups, so being invited is opt-in. Minors never post one.
 */
export const PlayerAvailability = z.object({
  id: AvailabilityId,
  /** Whose post it is: a Person (row shape 18, C30.15; stored as `playerId` before). */
  personId: PersonId,
  role: z.enum(['goalkeeper', 'outfield', 'either']),
  /** 0 is Sunday, as `Date.getDay`. */
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  periods: z.array(DayPeriod).min(1).max(3),
  /** Where they can get to, in their words: a neighbourhood, a zone. */
  area: z.string().trim().min(1).max(60),
  note: PostNote.optional(),
  postedAt: Instant,
  /** Posts lapse on their own, so the list never fills with people long gone. */
  until: Instant,
  status: z.enum(['open', 'withdrawn']),
})
export type PlayerAvailability = z.infer<typeof PlayerAvailability>

/** A post stored before row shape 18 names its Person `playerId`: read under the new name. */
function underPersonId(row: unknown): unknown {
  if (typeof row !== 'object' || row === null || 'personId' in row || !('playerId' in row)) {
    return row
  }
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key === 'playerId' ? 'personId' : key, value]),
  )
}

/**
 * A post as the store holds it (C30.15, shape 18): whose it is is a Person,
 * `personId` since the release that writes shape 18. A post stored before
 * names it `playerId` and is read under the new name, so every reader keeps
 * the one shape until the upgrade (`20261219_availability_people`) has
 * stored every post again.
 */
export const StoredAvailability = z.preprocess(underPersonId, PlayerAvailability)

/**
 * A stored row as code that takes rows unparsed reads it (the API's caches,
 * C30.15): a post stored before shape 18 under the new name; any other row
 * as it is.
 */
export function rowAsRead(resource: string, row: unknown): unknown {
  return resource === 'availabilities' ? underPersonId(row) : row
}

/** How long a post stays up unless withdrawn. */
export const availabilityDays = 14

export function availabilityOpen(availability: PlayerAvailability, now: string): boolean {
  return availability.status === 'open' && now < availability.until
}

/** Whether someone free in this role can fill a call for that role. */
export function fitsRole(available: PlayerAvailability['role'], role: CallRole): boolean {
  return available === 'either' || available === role
}
