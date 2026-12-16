import { z } from 'zod'
import { BestOf, BestShown, RankedBallot, voicesAt, type Voices } from './best-of'
import { teamRoster, type Competition } from './competition'
import { type Group } from './group'
import { CompetitionId, Instant, PollId, type MatchId, type PlayerId, type TeamId } from './ids'
import { participantsOf, type Match, type MatchEvent } from './match'
import { type Position } from './player'

/*
 * "Melhores do campeonato": the pelada's ranked vote (`best-of.ts`), about a
 * whole championship and once per award. The ballots, their two voices and
 * their weights are the session poll's; only who votes and who can be named
 * differ, and both are decided here, for the server and the screen alike
 * (architecture.md section 11, "The best of a championship").
 */

/** What a championship elects by vote. What is counted (scorers, defences) is not voted. */
export const CompetitionAward = z.enum(['bestPlayer', 'bestKeeper'])
export type CompetitionAward = z.infer<typeof CompetitionAward>
export const competitionAwards: readonly CompetitionAward[] = CompetitionAward.options

/**
 * One award's ballots. A championship has at most one per award, made by its
 * first ballot. Whether the vote is open is not kept here: it is one answer
 * for both awards, read from the championship (`awardVote`).
 */
export const CompetitionPoll = z.object({
  id: PollId,
  competitionId: CompetitionId,
  award: CompetitionAward,
  /**
   * Every ballot where it is stored; to a reader only their own
   * (`competitionPollAsRead`). Absent where stored on a vote that keeps its
   * ballots as rows (`ballot.ts`, row shape 16); always sent, folded from them.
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
})
export type CompetitionPoll = z.infer<typeof CompetitionPoll>

/** How long the awards' vote stays open after the championship is over, when nobody closes it. */
export const awardVoteDays = 7

export type AwardVote =
  /** The championship is still played. */
  | { kind: 'waiting' }
  /** `closesAt` is when it closes by itself; absent when the end was never stamped. */
  | { kind: 'open'; closesAt: Instant | undefined }
  /** An organizer closed it, or its days ran out: the result stands and nobody votes. */
  | { kind: 'closed' }

/**
 * When the awards' vote closes by itself: `awardVoteDays` after its champion
 * became known. Absent on one that ended before the stamp existed (no
 * deadline) and on one still played.
 */
export function awardVoteClosesAt(
  competition: Pick<Competition, 'status' | 'finishedAt'>,
): Instant | undefined {
  if (competition.status !== 'finished' || competition.finishedAt === undefined) return undefined
  const closes = Date.parse(competition.finishedAt) + awardVoteDays * 24 * 60 * 60 * 1000
  return Instant.parse(new Date(closes).toISOString())
}

/**
 * Where the awards' vote stands at `now`: the one answer for the server and
 * the screen. An organizer's close is `voteClosedAt`, and so is the close by
 * its days running out once written (C30.6: `closeDuePolls` stamps a group
 * championship's at its deadline). Until then, and for a championship of no
 * group, the deadline is read here.
 */
export function awardVote(
  competition: Pick<Competition, 'status' | 'finishedAt' | 'voteClosedAt'>,
  now: Instant,
): AwardVote {
  if (competition.status !== 'finished') return { kind: 'waiting' }
  if (competition.voteClosedAt !== undefined) return { kind: 'closed' }
  const closesAt = awardVoteClosesAt(competition)
  if (closesAt === undefined) return { kind: 'open', closesAt: undefined }
  return Date.parse(now) >= Date.parse(closesAt) ? { kind: 'closed' } : { kind: 'open', closesAt }
}

/**
 * How a championship's award votes are counted (decision 68): one voice for a
 * championship of no group, which has no organizers; else its group's
 * organizers when the vote closed (`voteClosedAt`, or when its days ran
 * out), or now while it is open or waiting (`voicesAt`).
 */
export function competitionVoices(
  competition: Pick<Competition, 'groupId' | 'status' | 'finishedAt' | 'voteClosedAt'>,
  group: Pick<Group, 'organizers'> | undefined,
  now: Instant,
): Voices {
  if (competition.groupId === undefined) return 'one'
  const vote = awardVote(competition, now)
  if (vote.kind !== 'closed') return voicesAt(group?.organizers, now)
  const closedAt = competition.voteClosedAt ?? awardVoteClosesAt(competition) ?? now
  return voicesAt(group?.organizers, closedAt)
}

/** Who a championship's awards are voted by and among. When is `awardVote`'s. */
export type AwardVoting = {
  /** Everyone on the pitch of one of its finished games: they vote. */
  played: ReadonlySet<PlayerId>
  /** Who can be named for each award, among those who played. */
  candidates: Record<CompetitionAward, PlayerId[]>
}

export function awardVoting(input: {
  competition: Pick<Competition, 'id' | 'teams'>
  /** The championship's games; others are ignored. */
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  positionOf: (playerId: PlayerId) => Position | undefined
}): AwardVoting {
  const { competition } = input
  /* A game from before kick-off snapshots is answered by the rosters, as a review's facts are. */
  const rosters = new Map<TeamId, readonly PlayerId[]>(
    competition.teams.map((team) => [team.id, teamRoster(team)]),
  )
  const played = new Set<PlayerId>()
  for (const match of input.matches) {
    if (match.context.kind !== 'competition' || match.context.competitionId !== competition.id) {
      continue
    }
    if (match.status !== 'finished') continue
    const sides = participantsOf(match, input.eventsByMatch.get(match.id) ?? [], rosters)
    for (const playerId of [...sides.home, ...sides.away]) played.add(playerId)
  }
  const everyone = [...played]
  return {
    played,
    candidates: {
      bestPlayer: everyone,
      bestKeeper: everyone.filter((playerId) => input.positionOf(playerId) === 'goalkeeper'),
    },
  }
}

export type AwardBallotRefusal = 'notOpen' | 'closed' | 'notVoter' | 'self' | 'notCandidate'

/**
 * Why a ballot is refused, or `null`. Organizers rank whether or not they
 * played; a player only a championship they played in. Nobody ranks
 * themselves, and only who played (in goal, for the goalkeeper's award) is ranked.
 */
export function awardBallotRefusal(input: {
  vote: AwardVote
  voting: AwardVoting
  award: CompetitionAward
  voterId: PlayerId
  organizer: boolean
  ranking: readonly PlayerId[]
}): AwardBallotRefusal | null {
  const { voting, voterId } = input
  if (input.vote.kind === 'waiting') return 'notOpen'
  if (input.vote.kind === 'closed') return 'closed'
  if (!input.organizer && !voting.played.has(voterId)) return 'notVoter'
  if (input.ranking.includes(voterId)) return 'self'
  const candidates = new Set(voting.candidates[input.award])
  if (input.ranking.some((playerId) => !candidates.has(playerId))) return 'notCandidate'
  return null
}
