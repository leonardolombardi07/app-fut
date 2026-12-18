import { competitionPlayers, keepersOf, type BoardTeam, type GroupId } from '@repo/domain'
import { useMemo } from 'react'
import {
  competitionTeams,
  editCompetitionTeams,
  useAskGroupFormAndBonds,
  useGroupBonds,
  useGroupForm,
  useStanding,
  useViewer,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { type BoardPlace } from '../../../../-shared/team-board/board-place'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { useGroupSquad, type Squad } from '../../../../-shared/use-squad'

/** A screen calls it once and passes the result down: the group's served form and bonds. */
export function useChampionshipTeams(
  championship: Championship,
  groupId: GroupId,
  manages: boolean,
) {
  /* Form and bonds travel together, not one after the other. */
  useAskGroupFormAndBonds(groupId)
  const { competition } = championship
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const form = useGroupForm(groupId)
  const groupSquad = useGroupSquad(groupId, form)
  const keepers = keepersOf(competition)
  /*
   * Only who was signed up waits for a team, in the order they signed up: never the whole group.
   * The shared goalkeepers are on no team, so they never wait for one.
   */
  const squad = useMemo((): Squad => {
    const shared = new Set(competition.keepers ?? [])
    const pool = competitionPlayers(competition).flatMap((id) => {
      const person = groupSquad.byId.get(id)
      return person?.available === true && !shared.has(id) ? [person] : []
    })
    const poolIds = pool.map((person) => person.id)
    return shared.size === 0
      ? { byId: groupSquad.byId, pool, poolIds }
      : { byId: groupSquad.byId, pool, poolIds, goalKept: true }
  }, [groupSquad, competition])
  const bonds = useGroupBonds(groupId, can('ties.view'))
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
      ...(edit.removed === undefined ? {} : { removed: edit.removed }),
      ...(edit.keepers === undefined ? {} : { keepers: { before: keepers, after: edit.keepers } }),
    })
  }

  return { competition, groupId, place, can, form, squad, bonds, teams, keepers, editable, commit }
}

export type ChampionshipTeams = ReturnType<typeof useChampionshipTeams>
