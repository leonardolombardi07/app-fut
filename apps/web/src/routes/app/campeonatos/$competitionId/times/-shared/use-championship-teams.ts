import { competitionPlayers, type BoardTeam, type GroupId } from '@repo/domain'
import { useMemo } from 'react'
import {
  competitionTeams,
  editCompetitionTeams,
  useBonds,
  useGroupInsights,
  useStanding,
  useViewer,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { type BoardPlace } from '../../../../-shared/team-board/board-place'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { useGroupSquad, type Squad } from '../../../../-shared/use-squad'

/**
 * What the championship's board and team pages need, as `useSessionDay` is
 * for a pelada day. A screen calls it once and passes the result down, so the
 * group's insights are computed once.
 */
export function useChampionshipTeams(
  championship: Championship,
  groupId: GroupId,
  manages: boolean,
) {
  const { competition } = championship
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const insights = useGroupInsights(groupId)
  const groupSquad = useGroupSquad(groupId, insights)
  /* Only who was signed up waits for a team, in the order they signed up: never the whole group. */
  const squad = useMemo((): Squad => {
    const pool = competitionPlayers(competition).flatMap((id) => {
      const person = groupSquad.byId.get(id)
      return person?.available === true ? [person] : []
    })
    return { byId: groupSquad.byId, pool, poolIds: pool.map((person) => person.id) }
  }, [groupSquad, competition])
  const bonds = useBonds(groupId, insights, can('ties.view'))
  const teams = useMemo(
    (): BoardTeam[] =>
      [...competition.teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    [competition.teams],
  )
  const place: BoardPlace = { kind: 'championship', competitionId: competition.id }
  const editable = manages && competition.status !== 'finished'

  /* Only through `editCompetitionTeams`, against the teams as they are stored now. */
  function commit(edit: Edit): Promise<boolean> {
    return editCompetitionTeams({
      competitionId: competition.id,
      before: competitionTeams(competition.id),
      after: edit.teams,
      label: edit.label,
      announce: edit.teams.length < competition.teams.length,
    })
  }

  return { competition, groupId, place, can, insights, squad, bonds, teams, editable, commit }
}

export type ChampionshipTeams = ReturnType<typeof useChampionshipTeams>
