import {
  squadOf,
  type BoardTeam,
  type Match,
  type PlayerId,
  type Side,
  type TeamId,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { collections } from './collections'
import { useReady } from './ready'

/*
 * The team a side of a match plays for, as it stands now: a pelada's board
 * team or a championship's roster. Read only when a lineup changes during a
 * match, to say who comes in as a reforco (design/day-teams.md 3.1). The
 * answer is stamped on the event, so nothing here is read again for the past.
 */

export type SideTeam = {
  /** Who is of the side's team. Absent: the side has no team (it was made for one match). */
  own: readonly PlayerId[] | undefined
  /** Who is of another team of the same day or championship. */
  elsewhere: readonly PlayerId[]
}

function sideTeamOf(teamId: TeamId, teams: readonly BoardTeam[]): SideTeam {
  const team = teams.find((row) => row.id === teamId)
  return {
    own: team === undefined ? undefined : squadOf(team.lineup),
    elsewhere: teams.flatMap((row) => (row.id === teamId ? [] : squadOf(row.lineup))),
  }
}

/**
 * Whether someone coming into a side is there on loan, as `withLoansMarked`
 * reads it at kick-off: not of the side's team, or, on a side with no team,
 * of somebody else's.
 */
export function isLoan(team: SideTeam, playerId: PlayerId): boolean {
  return team.own === undefined ? team.elsewhere.includes(playerId) : !team.own.includes(playerId)
}

/** The same answer outside a component, as the collections hold it now: for the command. */
export function sideTeamNow(match: Match, teamId: TeamId): SideTeam {
  const { context } = match
  if (context.kind === 'session') {
    const { sessionId } = context
    return sideTeamOf(
      teamId,
      collections().teams.toArray.filter((team) => team.sessionId === sessionId),
    )
  }
  return sideTeamOf(teamId, collections().competitions.get(context.competitionId)?.teams ?? [])
}

/**
 * The teams a match's sides play for, live: a pelada's board teams or a
 * championship's. What the lineup sheet repaints a team through.
 */
export function useMatchTeams(match: Match): readonly BoardTeam[] {
  useReady('teams', 'competitions')
  const { context } = match
  const sessionId = context.kind === 'session' ? context.sessionId : undefined
  const competitionId = context.kind === 'competition' ? context.competitionId : undefined
  const sessionTeams = useLiveQuery((q) =>
    q.from({ row: collections().teams }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
  /* A championship is one row with its teams inside: few rows, read whole and picked here. */
  const competition = useLiveQuery((q) => q.from({ row: collections().competitions })).data.find(
    (row) => row.id === competitionId,
  )
  return competition?.teams ?? sessionTeams
}

/** Each side's team, live: who the lineup sheet lists as the team's own and who as a reforco. */
export function useSideTeams(match: Match): Record<Side, SideTeam> {
  const teams = useMatchTeams(match)
  return {
    home: sideTeamOf(match.homeTeamId, teams),
    away: sideTeamOf(match.awayTeamId, teams),
  }
}
