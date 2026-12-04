import { z } from 'zod'
import {
  AttributeGroup,
  Attributes,
  attributesIn,
  detailValue,
  groupValue,
  type AttributeName,
} from './attributes'
import { GroupId, Instant, PlayerId, SessionId, type MatchId } from './ids'
import { participantsOf, type Match, type MatchEvent } from './match'
import { type Attendance } from './session'
import { can, type Standing } from './permissions'
import { type Player } from './player'
import { trimmedMean } from './rating'
import { SkillScore, skillScore } from './score'

/*
 * Player reviews (avaliações, section 26 of the architecture record): one
 * person's dated view of another's level in a group, from just the main score
 * to every attribute, optionally about one pelada. Rows are kept: reviewing
 * again adds a row, so the trend has a past. Only the reviewer's latest
 * review counts, so reviewing often adds no weight. A review taken back keeps
 * its row with `withdrawnAt` and counts nowhere.
 */

export const ReviewId = z.string().min(1).brand<'ReviewId'>()
export type ReviewId = z.infer<typeof ReviewId>

/** Whose view a review is, stamped by the server from the reviewer's standing when sent. */
export const ReviewVoice = z.enum(['organizer', 'player'])
export type ReviewVoice = z.infer<typeof ReviewVoice>

export const Review = z.object({
  id: ReviewId,
  groupId: GroupId,
  /** Who is reviewed. */
  playerId: PlayerId,
  reviewerId: PlayerId,
  at: Instant,
  /** The pelada it is about, when it was given after one. */
  sessionId: SessionId.optional(),
  voice: ReviewVoice,
  /** The main score: every review has one, however little else it says. */
  overall: SkillScore,
  /** Whatever groups or details the reviewer also rated; often none. */
  attributes: Attributes,
  /** Taken back by its author: kept, and read nowhere. */
  withdrawnAt: Instant.optional(),
})
export type Review = z.infer<typeof Review>

/** Fewer reviewers than this and only the organizers see the numbers: one voice would be readable. */
export const minReviewersShown = 3
/** A current review this far from the consensus is pointed out to the organizers. */
export const outlierGap = 20

/** Each reviewer's latest review still standing, as it was at `asOf` (default: now). */
export function currentReviews(reviews: readonly Review[], asOf?: Instant): Review[] {
  const latest = new Map<PlayerId, Review>()
  for (const review of reviews) {
    if (review.withdrawnAt !== undefined) continue
    if (asOf !== undefined && review.at > asOf) continue
    const known = latest.get(review.reviewerId)
    if (known === undefined || review.at > known.at) latest.set(review.reviewerId, review)
  }
  return [...latest.values()]
}

/** One number as the reviewers see it, and how many of them said it. */
export type Consensus = { value: SkillScore; reviewers: number }

function consensusOf(values: readonly number[]): Consensus | null {
  const value = trimmedMean(values)
  return value === null ? null : { value: skillScore(value), reviewers: values.length }
}

export type ReviewSummary = {
  /** The reviews that count: one per reviewer. */
  current: Review[]
  /** The main score: the mean of current reviews, without the extremes once there are five. */
  overall: Consensus | null
  /** Each voice apart, for the organizers. */
  voices: Record<ReviewVoice, Consensus | null>
  /** Per group, from the reviews that rated it. */
  groups: ReadonlyMap<AttributeGroup, Consensus>
  /** Per detail, only from reviews that went into the details of its group. */
  details: ReadonlyMap<AttributeName, Consensus>
  lastAt: Instant | null
}

/** What one player's reviews say together. Pass that player's reviews only. */
export function reviewSummary(reviews: readonly Review[]): ReviewSummary {
  const current = currentReviews(reviews)
  const groups = new Map<AttributeGroup, Consensus>()
  const details = new Map<AttributeName, Consensus>()
  for (const group of AttributeGroup.options) {
    const values: number[] = []
    for (const review of current) {
      const value = groupValue(review.attributes, group)
      if (value !== null) values.push(value)
    }
    const consensus = consensusOf(values)
    if (consensus) groups.set(group, consensus)
    const detailed = current.filter((review) => review.attributes[group]?.kind === 'detailed')
    for (const { name } of attributesIn(group)) {
      const detail = consensusOf(
        detailed.flatMap((review) => detailValue(review.attributes, group, name) ?? []),
      )
      if (detail) details.set(name, detail)
    }
  }
  function byVoice(voice: ReviewVoice) {
    return consensusOf(
      current.filter((review) => review.voice === voice).map((review) => review.overall),
    )
  }
  return {
    current,
    overall: consensusOf(current.map((review) => review.overall)),
    voices: { organizer: byVoice('organizer'), player: byVoice('player') },
    groups,
    details,
    lastAt: current.reduce<Instant | null>(
      (last, review) => (last === null || review.at > last ? review.at : last),
      null,
    ),
  }
}

/** One point of the consensus over time: its value from that day until the next point. */
export type ReviewTrendPoint = { at: Instant; value: SkillScore; reviewers: number }

/**
 * The consensus after each day someone reviewed, oldest first. Days are UTC
 * dates, so several reviews of one evening are one step. A point with fewer
 * than `minReviewersShown` reviewers is for the organizers only.
 */
export function reviewTrend(reviews: readonly Review[]): ReviewTrendPoint[] {
  const days = new Map<string, Instant>()
  for (const review of reviews) {
    if (review.withdrawnAt !== undefined) continue
    const day = review.at.slice(0, 10)
    const known = days.get(day)
    if (known === undefined || review.at > known) days.set(day, review.at)
  }
  const points: ReviewTrendPoint[] = []
  for (const at of [...days.values()].sort()) {
    const consensus = consensusOf(currentReviews(reviews, at).map((review) => review.overall))
    if (consensus) points.push({ at, value: consensus.value, reviewers: consensus.reviewers })
  }
  return points
}

/** Whether a current review stands far from what everyone else says. */
export function isOutlier(review: Review, summary: ReviewSummary): boolean {
  const overall = summary.overall
  if (overall === null || overall.reviewers < minReviewersShown) return false
  return Math.abs(review.overall - overall.value) >= outlierGap
}

/** The main scores that feed the rating's peer part: one per reviewer. */
export function peerScoresOf(reviews: readonly Review[]): SkillScore[] {
  return currentReviews(reviews).map((review) => review.overall)
}

/** Why someone may not review a player; `null` when they may. */
export type ReviewRefusal =
  | 'self'
  /** The reviewer is not in the group. */
  | 'outsider'
  /** The player is not in the group. */
  | 'notInGroup'
  /** Only organizers review a minor. */
  | 'minor'
  /** A player reviews only someone they have played a finished pelada with. */
  | 'neverPlayedTogether'
  /** A review about a pelada needs the player there, and a player reviewer too. */
  | 'notAtSession'
  /** A review about a pelada waits until it is finished. */
  | 'sessionNotFinished'

export type ReviewCheck = {
  reviewer: { id: PlayerId; standing: Standing }
  player: { id: PlayerId; standing: Standing; ageBand: Player['ageBand'] }
  /** Finished peladas of the group both were at. */
  sharedSessions: number
  /** Set for a review about one pelada. */
  session?: { finished: boolean; reviewerThere: boolean; playerThere: boolean }
}

/**
 * Who may review whom, read by the screens and enforced by the API. Organizers
 * review anyone in the group; everyone else only people they played with, so
 * an opinion always comes from the pitch.
 */
export function reviewRefusal(check: ReviewCheck): ReviewRefusal | null {
  const { reviewer, player, session } = check
  if (reviewer.id === player.id) return 'self'
  if (reviewer.standing === 'outsider') return 'outsider'
  if (player.standing === 'outsider') return 'notInGroup'
  const organizer = reviewer.standing === 'admin'
  if (player.ageBand === 'teen' && !organizer) return 'minor'
  if (session) {
    if (!session.finished) return 'sessionNotFinished'
    if (!session.playerThere || (!organizer && !session.reviewerThere)) return 'notAtSession'
    return null
  }
  if (!organizer && check.sharedSessions === 0) return 'neverPlayedTogether'
  return null
}

/** What a viewer may read of one player's reviews. */
export type ReviewAccess =
  /** The organizers: every review with who gave it, each voice and the trend. */
  | { kind: 'everything' }
  /** The consensus, its count and the trend, never who said what. */
  | { kind: 'consensus' }
  /** Too few reviewers to show without giving someone's opinion away. */
  | { kind: 'tooFew'; reviewers: number }
  | { kind: 'none' }

export function reviewAccess(input: {
  viewer: Standing
  player: { ageBand: Player['ageBand'] }
  reviewers: number
}): ReviewAccess {
  if (can(input.viewer, 'reviews.view')) return { kind: 'everything' }
  /* A minor's reviews stay with the organizers: no peer verdict about a child goes round. */
  if (input.viewer === 'outsider' || input.player.ageBand === 'teen') return { kind: 'none' }
  if (input.reviewers < minReviewersShown) return { kind: 'tooFew', reviewers: input.reviewers }
  return { kind: 'consensus' }
}

/**
 * Who was at each session: answered "in" and not marked absent, or on the
 * pitch of one of its finished matches. What decides who may review whom.
 */
export function presentBySession(input: {
  attendances: readonly Attendance[]
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
}): Map<SessionId, Set<PlayerId>> {
  const present = new Map<SessionId, Set<PlayerId>>()
  function add(sessionId: SessionId, playerId: PlayerId) {
    const there = present.get(sessionId) ?? new Set<PlayerId>()
    there.add(playerId)
    present.set(sessionId, there)
  }
  for (const row of input.attendances) {
    if (row.answer === 'in' && row.present !== false) add(row.sessionId, row.playerId)
  }
  for (const match of input.matches) {
    if (match.context.kind !== 'session' || match.status !== 'finished') continue
    const played = participantsOf(match, input.eventsByMatch.get(match.id) ?? [])
    for (const playerId of [...played.home, ...played.away]) add(match.context.sessionId, playerId)
  }
  return present
}

/** How many of those sessions two people were both at. */
export function sessionsTogether(
  present: ReadonlyMap<SessionId, ReadonlySet<PlayerId>>,
  a: PlayerId,
  b: PlayerId,
): number {
  let count = 0
  for (const there of present.values()) if (there.has(a) && there.has(b)) count++
  return count
}
