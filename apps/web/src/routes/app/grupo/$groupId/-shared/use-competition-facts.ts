import {
  teamRoster,
  type Competition,
  type CompetitionId,
  type CompetitionTeam,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { now, type GroupFactsPages } from '@/lib/data'

/** Where a championship is in its life: no game played yet, being played, or decided. */
export type Phase = 'upcoming' | 'running' | 'finished'

export type CompetitionFacts = {
  phase: Phase
  live: boolean
  /** Games the format has now: not discarded and not set aside. */
  games: number
  /** Of those, the ones with a result. */
  played: number
  /** The first and the last day with a game, played or on the schedule. Absent: nothing dated. */
  span: { from: string; to: string } | undefined
  /** The next game on the schedule. Absent when none is dated. */
  next: string | undefined
  /** Everyone registered on a team. */
  players: ReadonlySet<PlayerId>
  /** Known once the championship is decided. */
  champion: CompetitionTeam | undefined
}

/**
 * Dates, progress and the champion are served (`groupFacts`); what depends on
 * the clock (the phase's next game) is picked here. A championship the
 * answer does not hold yet, just set up, has no game: it is shown as one.
 */
export function useCompetitionFacts(
  competitions: readonly Competition[],
  /** The group's facts: the championships come with the first page. */
  pages: GroupFactsPages,
): ReadonlyMap<CompetitionId, CompetitionFacts> {
  const served = pages.championships
  return useMemo(() => {
    const at = now()
    const byId = new Map(served.map((entry) => [entry.competitionId, entry]))
    const facts = new Map<CompetitionId, CompetitionFacts>()
    for (const competition of competitions) {
      const entry = byId.get(competition.id)
      const played = entry?.played ?? 0
      const live = entry?.live ?? false
      const decided = competition.status === 'finished'
      const championId = decided ? entry?.champion : undefined
      facts.set(competition.id, {
        phase: decided ? 'finished' : played > 0 || live ? 'running' : 'upcoming',
        live,
        games: entry?.games ?? 0,
        played,
        span: entry?.span,
        next: entry?.scheduled.find((date) => date >= at),
        players: new Set(competition.teams.flatMap(teamRoster)),
        champion: competition.teams.find((team) => team.id === championId),
      })
    }
    return facts
  }, [served, competitions])
}
