import {
  squadOf,
  type BoardTeam,
  type Match,
  type PlayerId,
  type Side,
  type TeamId,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useSubjectsReady } from './subjects/ready'
import { rowNow, rowsNow, subjectOfMatch, useSubjectRows } from './subjects/rows'

/*
 * The team a side of a match plays for, as it stands now: a pelada's board
 * team or a championship's roster. A reforco is stamped on the event
 * (architecture.md section 18, "Reforcos"), so nothing here is read again for the past.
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

/** Outside a component, as the held subjects show it now: for the command. */
export function sideTeamNow(match: Match, teamId: TeamId): SideTeam {
  const { context } = match
  if (context.kind === 'session') {
    const { sessionId } = context
    return sideTeamOf(
      teamId,
      rowsNow('teams').filter((team) => team.sessionId === sessionId),
    )
  }
  return sideTeamOf(teamId, rowNow('competitions', context.competitionId)?.teams ?? [])
}

/** The teams of a match's day or championship, from the subject that holds the match. */
export function useMatchTeams(match: Match): readonly BoardTeam[] {
  useSubjectsReady(subjectOfMatch(match))
  const { context } = match
  const sessionId = context.kind === 'session' ? context.sessionId : undefined
  const competitionId = context.kind === 'competition' ? context.competitionId : undefined
  const teams = useSubjectRows('teams')
  const competitions = useSubjectRows('competitions')
  const sessionTeams = useLiveQuery((q) =>
    teams === undefined || sessionId === undefined
      ? undefined
      : q.from({ row: teams }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
  const competition = useLiveQuery((q) =>
    competitions === undefined || competitionId === undefined
      ? undefined
      : q.from({ row: competitions }).where(({ row }) => eq(row.id, competitionId)),
  ).data?.[0]
  return competition?.teams ?? sessionTeams ?? noTeams
}

const noTeams: BoardTeam[] = []

export function useSideTeams(match: Match): Record<Side, SideTeam> {
  const teams = useMatchTeams(match)
  return {
    home: sideTeamOf(match.homeTeamId, teams),
    away: sideTeamOf(match.awayTeamId, teams),
  }
}
