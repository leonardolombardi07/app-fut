import {
  competitionPlayers,
  displayName,
  squadOf,
  type BoardTarget,
  type BoardTeam,
  type PlayerId,
  type TeamId,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { addPlayers, changeCompetitionPlayers, useMemberships } from '@/lib/data'
import { type Candidate, type CandidateGroup } from '../../../../-shared/player-add/player-search'
import { type BoardAdding } from '../../../../-shared/team-board/adding'
import { moved, type Edit } from '../../../../-shared/team-board/team-actions'
import { type ChampionshipTeams } from '../-shared/use-championship-teams'

/**
 * What a championship's board columns can add: who is signed up (waiting or
 * on another team) and, for its organizer, anyone else in the group or
 * someone new, who is signed up on the way in.
 *
 * Into a team, a group member moves straight there: the teams' command signs
 * them up as it takes them, so it is one step of undo. Into the people
 * waiting, they are signed up (`changeCompetitionPlayers`, undone on its own).
 * Someone new is added to the group first, which is not undone, as on a
 * pelada's board: undo would be a way around the group's own list.
 */
export function useChampionshipAdding(
  board: ChampionshipTeams,
  teams: readonly BoardTeam[],
  onEdit: (edit: Edit) => void,
): BoardAdding {
  const intl = useIntl()
  const { competition, squad, groupId } = board
  const memberships = useMemberships(groupId)
  const signedUp = new Set(competitionPlayers(competition))

  function teamOf(playerId: PlayerId): BoardTeam | undefined {
    return teams.find((team) => squadOf(team.lineup).includes(playerId))
  }

  function move(playerId: PlayerId, column: TeamId | null): void {
    const target: BoardTarget =
      column === null ? { kind: 'waiting' } : { kind: 'team', teamId: column }
    const edit = moved(
      [...teams],
      squad,
      { playerId, teamId: teamOf(playerId)?.id ?? null },
      target,
    )
    if (edit) onEdit(edit)
  }

  function signUp(playerId: PlayerId): Promise<boolean> {
    return changeCompetitionPlayers({
      competitionId: competition.id,
      add: [playerId],
      remove: [],
      label: { id: 'change.competition.players.add', values: { count: 1 } },
    })
  }

  function groups(column: TeamId | null): readonly CandidateGroup[] {
    const own = column === null ? undefined : teams.find((team) => team.id === column)
    const here = new Set(
      own === undefined
        ? squad.poolIds.filter((id) => teamOf(id) === undefined)
        : squadOf(own.lineup),
    )
    const collator = new Intl.Collator(intl.locale)
    function byName(a: Candidate, b: Candidate): number {
      return collator.compare(a.name, b.name)
    }
    /* The people waiting first, as they are who a team usually takes; then other teams'. */
    const signed = squad.pool
      .flatMap((person) => {
        if (here.has(person.id)) return []
        const team = teamOf(person.id)
        const detail = team?.name ?? intl.formatMessage({ id: 'board.add.waiting' })
        return [
          {
            rank: team === undefined ? 0 : 1,
            candidate: { player: person.player, name: person.name, detail },
          },
        ]
      })
      .sort((a, b) => a.rank - b.rank || byName(a.candidate, b.candidate))
      .map((row) => row.candidate)
    const others = memberships
      .flatMap((membership): Candidate[] => {
        if (signedUp.has(membership.playerId)) return []
        const person = squad.byId.get(membership.playerId)
        if (!person) return []
        return [
          {
            player: person.player,
            name: displayName(person.player),
            detail: intl.formatMessage({ id: 'championship.add.notSignedUp' }),
          },
        ]
      })
      .sort(byName)
    return [
      {
        key: 'participants',
        label: intl.formatMessage({ id: 'board.add.participants' }),
        people: signed,
        idle: true,
      },
      {
        key: 'others',
        label: intl.formatMessage({ id: 'championship.add.others' }),
        people: others,
      },
    ]
  }

  /* The group is always there to sign up from. */
  function has(): boolean {
    return true
  }

  function pick(playerId: PlayerId, column: TeamId | null): void {
    if (column !== null || signedUp.has(playerId)) {
      move(playerId, column)
      return
    }
    void signUp(playerId)
  }

  async function create(name: string, column: TeamId | null): Promise<boolean> {
    const [firstName = name, ...rest] = name.split(/\s+/)
    const lastName = rest.join(' ')
    const added = await addPlayers(
      { groupId, players: [{ firstName, ...(lastName === '' ? {} : { lastName }) }] },
      /* Their sign-up or their team follows, and undoing the first of the two would leave half. */
      { undoable: false },
    )
    const playerId = added?.[0]
    if (playerId === undefined) return false
    if (column === null) return signUp(playerId)
    move(playerId, column)
    return true
  }

  return { groups, has, pick, create }
}
