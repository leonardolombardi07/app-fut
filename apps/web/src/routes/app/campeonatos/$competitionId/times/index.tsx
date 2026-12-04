import {
  competitionPlayers,
  emptyLineup,
  freePaletteEntry,
  paletteColours,
  mayAddTeams,
  type BoardTeam,
  type GroupId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import {
  competitionTeams,
  editCompetitionTeams,
  newTeamId,
  useBonds,
  useGroupInsights,
  useNow,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { TeamBoard } from '../../../-shared/team-board/team-board'
import { useGroupSquad } from '../../../-shared/use-squad'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'
import { SignUp } from './-index/sign-up'

export const Route = createFileRoute('/app/campeonatos/$competitionId/times/')({
  head: () => pageHead({ title: 'meta.competition.teams.title' }),
  component: TeamsScreen,
})

function TeamsScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="teams" fill>
      {(championship, manages) =>
        championship.competition.groupId === undefined ? null : (
          <Teams
            championship={championship}
            manages={manages}
            groupId={championship.competition.groupId}
          />
        )
      }
    </ChampionshipScreen>
  )
}

/**
 * A championship's teams on the session's Trello board: a column each, the
 * group's other players waiting first. Moving someone never changes a game
 * already played: each game kept who played when it started.
 */
function Teams({
  championship,
  manages,
  groupId,
}: {
  championship: Championship
  manages: boolean
  groupId: GroupId
}) {
  const intl = useIntl()
  const at = useNow()
  const { competition } = championship
  const insights = useGroupInsights(groupId)
  const groupSquad = useGroupSquad(groupId, insights)
  /* Only who was signed up waits for a team: never the whole group. */
  const squad = useMemo(() => {
    const signed = new Set(competitionPlayers(competition))
    const pool = groupSquad.pool.filter((person) => signed.has(person.id))
    return { ...groupSquad, pool, poolIds: pool.map((person) => person.id) }
  }, [groupSquad, competition])
  const bonds = useBonds(groupId, insights, false)
  const teams = [...competition.teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  function addTeam(): void {
    const team: BoardTeam = {
      id: newTeamId(),
      colours: paletteColours(freePaletteEntry(competition.teams)),
      name: intl.formatMessage(
        { id: 'competitions.create.teamName' },
        { number: competition.teams.length + 1 },
      ),
      lineup: emptyLineup(competition.playersPerTeam),
      order: Math.min(99, Math.max(-1, ...teams.map((row) => row.order)) + 1),
      cardOrder: [],
    }
    void editCompetitionTeams({
      competitionId: competition.id,
      before: competitionTeams(competition.id),
      after: [...competitionTeams(competition.id), team],
      label: { id: 'change.team.add', values: { team: team.name } },
      announce: true,
    })
  }

  return (
    <div className="flex flex-col gap-3 md:flex-1">
      <h2 className="sr-only">
        <FormattedMessage id="championship.area.teams" />
      </h2>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="championship.teams.hint" />
        </p>
        {manages && competition.status !== 'finished' ? (
          <SignUp competition={competition} groupId={groupId} />
        ) : null}
      </div>
      <TeamBoard
        groupId={groupId}
        teams={teams}
        squad={squad}
        bonds={bonds}
        fill
        onEdit={
          manages && competition.status !== 'finished'
            ? (edit) => {
                void editCompetitionTeams({
                  competitionId: competition.id,
                  before: competitionTeams(competition.id),
                  after: edit.teams,
                  label: edit.label,
                  announce: edit.teams.length < competition.teams.length,
                })
              }
            : undefined
        }
        onAddTeam={
          manages &&
          mayAddTeams(competition, {
            firstStageComplete: championship.view.stages[0]?.complete ?? false,
            now: at,
          })
            ? addTeam
            : undefined
        }
        onAbsent={undefined}
        onEditTies={undefined}
      />
    </div>
  )
}
