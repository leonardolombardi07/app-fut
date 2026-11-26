import {
  championshipOf,
  teamRoster,
  type Competition,
  type CompetitionId,
  type CompetitionTeam,
  type Match,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { groupEventsByMatch, now, useMatchEvents, useMatches, useRulingsIn } from '@/lib/data'

/** Where a championship is in its life: no game played yet, being played, or decided. */
export type Phase = 'upcoming' | 'running' | 'finished'

/** What a card says about one championship, derived from its games. */
export type CompetitionFacts = {
  phase: Phase
  /** A game is being played right now. */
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

/** A game that counts on the card: discarded and shelved games are not on the schedule. */
function counts(match: Match): boolean {
  return (
    match.status !== 'discarded' &&
    match.context.kind === 'competition' &&
    match.context.shelved === undefined
  )
}

/** When a game is or was: when it started, or else when it is planned. */
function dateOf(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt
}

/**
 * Facts for every championship of a group, so the list can be searched,
 * filtered and sorted by them. Dates and progress come from the games alone;
 * only the decided championships read their logs, to name the champion.
 */
export function useCompetitionFacts(
  competitions: readonly Competition[],
): ReadonlyMap<CompetitionId, CompetitionFacts> {
  const allMatches = useMatches()
  const byCompetition = useMemo(() => {
    const wanted = new Set(competitions.map((competition) => competition.id))
    const grouped = new Map<CompetitionId, Match[]>()
    for (const match of allMatches) {
      if (match.context.kind !== 'competition' || !wanted.has(match.context.competitionId)) continue
      const list = grouped.get(match.context.competitionId)
      if (list) list.push(match)
      else grouped.set(match.context.competitionId, [match])
    }
    return grouped
  }, [allMatches, competitions])

  const finished = useMemo(
    () => competitions.filter((competition) => competition.status === 'finished'),
    [competitions],
  )
  const finishedIds = useMemo(() => finished.map((competition) => competition.id), [finished])
  const finishedMatchIds = useMemo(
    () =>
      finished.flatMap((competition) =>
        (byCompetition.get(competition.id) ?? []).map((match) => match.id),
      ),
    [finished, byCompetition],
  )
  const finishedEvents = useMatchEvents(finishedMatchIds)
  const finishedRulings = useRulingsIn(finishedIds)

  return useMemo(() => {
    const at = now()
    const events = groupEventsByMatch(finishedEvents)
    const facts = new Map<CompetitionId, CompetitionFacts>()
    for (const competition of competitions) {
      const all = byCompetition.get(competition.id) ?? []
      const games = all.filter(counts)
      let played = 0
      let live = false
      let from: string | undefined
      let to: string | undefined
      let next: string | undefined
      for (const game of games) {
        if (game.status === 'finished') played += 1
        if (game.status === 'live') live = true
        const date = dateOf(game)
        if (date !== undefined) {
          if (from === undefined || date < from) from = date
          if (to === undefined || date > to) to = date
        }
        if (
          game.status === 'scheduled' &&
          game.scheduledAt !== undefined &&
          game.scheduledAt >= at &&
          (next === undefined || game.scheduledAt < next)
        ) {
          next = game.scheduledAt
        }
      }
      const decided = competition.status === 'finished'
      const championId = decided
        ? championshipOf(
            competition,
            all,
            events,
            finishedRulings.filter((ruling) => ruling.competitionId === competition.id),
          ).champion
        : undefined
      facts.set(competition.id, {
        phase: decided ? 'finished' : played > 0 || live ? 'running' : 'upcoming',
        live,
        games: games.length,
        played,
        span: from === undefined || to === undefined ? undefined : { from, to },
        next,
        players: new Set(competition.teams.flatMap(teamRoster)),
        champion: competition.teams.find((team) => team.id === championId),
      })
    }
    return facts
  }, [competitions, byCompetition, finishedEvents, finishedRulings])
}
