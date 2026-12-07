import { z } from 'zod'
import { RankedBallot } from './best-of'
import { teamRoster, type Competition } from './competition'
import { CompetitionId, PollId, type MatchId, type PlayerId, type TeamId } from './ids'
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

/** One award's poll. A championship has at most one per award. */
export const CompetitionPoll = z.object({
  id: PollId,
  competitionId: CompetitionId,
  award: CompetitionAward,
  status: z.enum(['open', 'closed']),
  ballots: z.array(RankedBallot),
})
export type CompetitionPoll = z.infer<typeof CompetitionPoll>

/** Who a championship's awards are voted by and among. */
export type AwardVoting = {
  /** Voting opens when the championship is over. */
  open: boolean
  /** Everyone on the pitch of one of its finished games: they vote. */
  played: ReadonlySet<PlayerId>
  /** Who can be named for each award, among those who played. */
  candidates: Record<CompetitionAward, PlayerId[]>
}

export function awardVoting(input: {
  competition: Pick<Competition, 'id' | 'status' | 'teams'>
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
    open: competition.status === 'finished',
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
  voting: AwardVoting
  award: CompetitionAward
  poll: Pick<CompetitionPoll, 'status'> | undefined
  voterId: PlayerId
  organizer: boolean
  ranking: readonly PlayerId[]
}): AwardBallotRefusal | null {
  const { voting, voterId } = input
  if (!voting.open) return 'notOpen'
  if (input.poll?.status === 'closed') return 'closed'
  if (!input.organizer && !voting.played.has(voterId)) return 'notVoter'
  if (input.ranking.includes(voterId)) return 'self'
  const candidates = new Set(voting.candidates[input.award])
  if (input.ranking.some((playerId) => !candidates.has(playerId))) return 'notCandidate'
  return null
}
