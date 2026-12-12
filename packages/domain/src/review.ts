import { z } from 'zod'
import {
  AttributeGroup,
  Attributes,
  attributesIn,
  detailValue,
  groupValue,
  type AttributeName,
} from './attributes'
import { teamRoster, type Competition } from './competition'
import {
  CompetitionId,
  GroupId,
  Instant,
  LocalDate,
  MatchId,
  PlayerId,
  SessionId,
  TeamId,
} from './ids'
import { participantsOf, type Match, type MatchEvent } from './match'
import { type Attendance, type Session } from './session'
import { zoned } from './zoned-time'
import { can, type Standing } from './permissions'
import { isMinorOn } from './minor'
import { type Player } from './player'
import { trimmedMean } from './rating'
import { SkillScore, skillScore } from './score'

/*
 * Player reviews (avaliacoes, section 26 of the architecture record): one
 * person's dated view of another's level in a group, from just the main score
 * to every attribute, optionally about one pelada, game, championship or
 * championship day, or just an overall impression. Rows are kept: reviewing
 * again adds a row, so the trend has a past. Only the reviewer's latest
 * review counts, so reviewing often adds no weight. A review taken back keeps
 * its row with `withdrawnAt` and counts nowhere.
 */

export const ReviewId = z.string().min(1).brand<'ReviewId'>()
export type ReviewId = z.infer<typeof ReviewId>

/**
 * What a review is about, when the reviewer says so: a pelada, one game (of a
 * pelada or a championship), a championship, or one day of a championship's
 * games. Absent: an overall impression. Either way only the reviewer's latest
 * review counts: the link says where an opinion came from, it never makes
 * one count twice.
 */
export const ReviewAbout = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({ kind: z.literal('match'), matchId: MatchId }),
  z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
  /** A championship's games of one date, on the championship's own clock. */
  z.object({ kind: z.literal('day'), competitionId: CompetitionId, date: LocalDate }),
])
export type ReviewAbout = z.infer<typeof ReviewAbout>

/** Whether two links name the same thing; two overall impressions are the same too. */
export function sameAbout(a: ReviewAbout | undefined, b: ReviewAbout | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  switch (a.kind) {
    case 'session':
      return b.kind === 'session' && a.sessionId === b.sessionId
    case 'match':
      return b.kind === 'match' && a.matchId === b.matchId
    case 'competition':
      return b.kind === 'competition' && a.competitionId === b.competitionId
    case 'day':
      return b.kind === 'day' && a.competitionId === b.competitionId && a.date === b.date
  }
}

/** A stable text key for a link, for lists and select values. */
export function aboutKey(about: ReviewAbout | undefined): string {
  if (about === undefined) return 'overall'
  switch (about.kind) {
    case 'session':
      return `session:${about.sessionId}`
    case 'match':
      return `match:${about.matchId}`
    case 'competition':
      return `competition:${about.competitionId}`
    case 'day':
      return `day:${about.competitionId}:${about.date}`
  }
}

/**
 * What a review's link is called by that the device may not hold: a finished
 * day or game lives in the group's history. A championship's name and its
 * teams' names are its own row's, which the device does hold.
 */
export const AboutNames = z.object({
  /** When it was: a pelada's start; a game's start, else when it was planned. */
  at: Instant.optional(),
  /** A pelada's game: its place in the day, the first started being 1. */
  number: z.number().int().min(1).optional(),
  /** A championship game's championship and two sides. */
  competitionId: CompetitionId.optional(),
  homeTeamId: TeamId.optional(),
  awayTeamId: TeamId.optional(),
})
export type AboutNames = z.infer<typeof AboutNames>

/**
 * The facts of a link, from the group's days and games; undefined for an
 * overall impression, a championship or its day (named by its own row), or
 * something no longer held.
 */
export function aboutNamesOf(
  about: ReviewAbout | undefined,
  held: {
    sessions: readonly Pick<Session, 'id' | 'startsAt'>[]
    matches: readonly Match[]
  },
): AboutNames | undefined {
  if (about === undefined) return undefined
  switch (about.kind) {
    case 'session': {
      const session = held.sessions.find((row) => row.id === about.sessionId)
      return session === undefined ? undefined : { at: session.startsAt }
    }
    case 'match': {
      const match = held.matches.find((row) => row.id === about.matchId)
      if (match === undefined) return undefined
      const at = match.startedAt ?? match.scheduledAt
      const when = at === undefined ? {} : { at }
      const context = match.context
      if (context.kind === 'competition') {
        return {
          ...when,
          competitionId: context.competitionId,
          homeTeamId: match.homeTeamId,
          awayTeamId: match.awayTeamId,
        }
      }
      /* Several games a day: named by their place in it, as the day's list does. */
      const number =
        held.matches
          .filter(
            (row) =>
              row.context.kind === 'session' &&
              row.context.sessionId === context.sessionId &&
              row.status !== 'discarded',
          )
          .sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))
          .findIndex((row) => row.id === match.id) + 1
      return { ...when, ...(number > 0 ? { number } : {}) }
    }
    case 'competition':
    case 'day':
      return undefined
  }
}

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
  /** What it is about, when the reviewer said; absent: an overall impression. */
  about: ReviewAbout.optional(),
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

/**
 * The rating's peer part (`RatingInput.peer`): the trimmed mean of the
 * reviewers' scores and their count, from `minReviewersShown` reviewers on,
 * for everyone alike; below that, nothing.
 */
export function peerOf(scores: readonly number[]): { mean: number; count: number } | null {
  const mean = trimmedMean(scores)
  return scores.length < minReviewersShown || mean === null ? null : { mean, count: scores.length }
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
  /** A review about something needs the player there, and a player reviewer too. */
  | 'notThere'
  /** A review about something waits until it is over (a championship: until a game of it is). */
  | 'notFinished'
  /** What it is about is not of this group. */
  | 'otherGroup'

export type ReviewCheck = {
  reviewer: { id: PlayerId; standing: Standing }
  /** `minor`: whether they are one today (`isMinorOn`). */
  player: { id: PlayerId; standing: Standing; minor: boolean }
  /** Finished peladas of the group both were at. */
  sharedSessions: number
  /**
   * Set for a review about something (`aboutFacts`): whether it is over and who
   * took part. `null`: it is not of this group, or does not exist.
   */
  about?: AboutFacts | null
}

/**
 * Who may review whom, read by the screens and enforced by the API. Organizers
 * review anyone in the group; everyone else only people they played with, so
 * an opinion always comes from the pitch.
 */
export function reviewRefusal(check: ReviewCheck): ReviewRefusal | null {
  const { reviewer, player, about } = check
  if (reviewer.id === player.id) return 'self'
  if (reviewer.standing === 'outsider') return 'outsider'
  if (player.standing === 'outsider') return 'notInGroup'
  const organizer = reviewer.standing === 'admin'
  if (player.minor && !organizer) return 'minor'
  if (about === null) return 'otherGroup'
  if (about !== undefined) {
    /* Taking part in it is playing together: the same pelada, game or championship. */
    if (!about.finished) return 'notFinished'
    if (!about.there.has(player.id) || (!organizer && !about.there.has(reviewer.id)))
      return 'notThere'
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
  player: Pick<Player, 'ageBand' | 'adultFrom'>
  reviewers: number
  at: Instant
}): ReviewAccess {
  if (can(input.viewer, 'reviews.view')) return { kind: 'everything' }
  /* A minor's reviews stay with the organizers: no peer verdict about a child goes round. */
  if (input.viewer === 'outsider' || isMinorOn(input.player, input.at)) return { kind: 'none' }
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

/** What a review's link says about the people in it: whether it is over, and who took part. */
export type AboutFacts = { finished: boolean; there: ReadonlySet<PlayerId> }

/** What `aboutFacts` reads: one group's history, championship games included. */
export type AboutHistory = {
  /** Who was at each session (`presentBySession`). */
  present: ReadonlyMap<SessionId, ReadonlySet<PlayerId>>
  sessions: readonly Pick<Session, 'id' | 'groupId' | 'status' | 'startsAt'>[]
  /** Every match the links may name: the group's peladas' and championships'. */
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  competitions: readonly Pick<Competition, 'id' | 'groupId' | 'timeZone' | 'teams' | 'startsAt'>[]
}

/** The date a championship game was played on, on the championship's clock. */
export function gameDayOf(match: Match, timeZone: string): LocalDate | null {
  const at = match.startedAt ?? match.scheduledAt
  return at === undefined ? null : LocalDate.parse(zoned(Date.parse(at), timeZone).day)
}

function playedIn(
  matches: readonly Match[],
  history: AboutHistory,
  competition?: Pick<Competition, 'teams'>,
): AboutFacts {
  /* A championship game from before kick-off snapshots is answered by the rosters. */
  const rosters = new Map<TeamId, readonly PlayerId[]>(
    competition?.teams.map((team) => [team.id, teamRoster(team)]),
  )
  const there = new Set<PlayerId>()
  let finished = false
  for (const match of matches) {
    if (match.status !== 'finished') continue
    finished = true
    const played = participantsOf(match, history.eventsByMatch.get(match.id) ?? [], rosters)
    for (const playerId of [...played.home, ...played.away]) there.add(playerId)
  }
  return { finished, there }
}

/**
 * Whether what a review is about is over, and who took part, by the same
 * reading as the pelada's (`presentBySession`): a game's are who were on its
 * pitch, a championship's or a day's who played one of its finished games.
 * `null` when it is not of this group.
 */
export function aboutFacts(
  about: ReviewAbout,
  groupId: GroupId,
  history: AboutHistory,
): AboutFacts | null {
  switch (about.kind) {
    case 'session': {
      const session = history.sessions.find((row) => row.id === about.sessionId)
      if (session?.groupId !== groupId) return null
      return {
        finished: session.status === 'finished',
        there: history.present.get(session.id) ?? new Set(),
      }
    }
    case 'match': {
      const match = history.matches.find((row) => row.id === about.matchId)
      if (match === undefined) return null
      const context = match.context
      if (context.kind === 'session') {
        const session = history.sessions.find((row) => row.id === context.sessionId)
        return session?.groupId === groupId ? playedIn([match], history) : null
      }
      const competition = history.competitions.find((row) => row.id === context.competitionId)
      return competition?.groupId === groupId ? playedIn([match], history, competition) : null
    }
    case 'competition':
    case 'day': {
      const competition = history.competitions.find((row) => row.id === about.competitionId)
      if (competition?.groupId !== groupId) return null
      const games = history.matches.filter(
        (match) =>
          match.context.kind === 'competition' &&
          match.context.competitionId === competition.id &&
          (about.kind === 'competition' || gameDayOf(match, competition.timeZone) === about.date),
      )
      return playedIn(games, history, competition)
    }
  }
}
