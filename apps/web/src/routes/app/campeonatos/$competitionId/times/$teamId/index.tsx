import { TeamId, type Competition, type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { useCompetition, useGroup, useStanding, useViewer } from '@/lib/data'
import { useChampionship } from '@/lib/competition/use-championship'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { TeamPage } from '../../../../-shared/team-page/team-page'
import { TeamSearch } from '../../../../-shared/team-page/team-search'
import { ShareLineups } from '../../../../-shared/share/share-lineups'
import { useManages } from '../../-shared/championship-hub'
import { useChampionshipTeams } from '../-shared/use-championship-teams'
import { TeamGames } from './-index/team-games'
import { pageHead } from '@/lib/head'
import { competitionTeamName } from '@/lib/team-label'
import { TeamNamesProvider } from '../../../../-shared/team-names'

export const Route = createFileRoute('/app/campeonatos/$competitionId/times/$teamId/')({
  params: { parse: (raw) => ({ teamId: TeamId.parse(raw.teamId) }) },
  head: () => pageHead({ title: 'meta.competition.team.title' }),
  validateSearch: TeamSearch,
  component: TeamScreen,
})

function TeamScreen() {
  const { competitionId, teamId } = Route.useParams()
  const competition = useCompetition(competitionId)
  if (competition?.groupId === undefined) return <NotFound />
  return <GuardedTeam competition={competition} groupId={competition.groupId} teamId={teamId} />
}

/* A team page is levels, attributes and who knows whom: the group's only. */
function GuardedTeam({
  competition,
  groupId,
  teamId,
}: {
  competition: Competition
  groupId: GroupId
  teamId: TeamId
}) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  return standing === 'outsider' ? (
    <NotFound />
  ) : (
    <Team competition={competition} groupId={groupId} teamId={teamId} />
  )
}

/** A championship's team, as a pelada day's team page: the same page, stored with `editCompetitionTeams`. */
function Team({
  competition,
  groupId,
  teamId,
}: {
  competition: Competition
  groupId: GroupId
  teamId: TeamId
}) {
  const intl = useIntl()
  const group = useGroup(groupId)
  const championship = useChampionship(competition)
  const manages = useManages(competition)
  const data = useChampionshipTeams(championship, groupId, manages)
  const { teams } = data
  const { com, aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const team = teams.find((row) => row.id === teamId)
  if (!team) return <NotFound />
  const compared = com === teamId ? undefined : teams.find((row) => row.id === com)

  return (
    <TeamNamesProvider place={{ kind: 'competition', competition }}>
      <Screen
        group={group}
        title={competitionTeamName(intl, competition, team)}
        kicker={competition.name}
        back={{
          to: '/app/campeonatos/$competitionId/times',
          params: { competitionId: competition.id },
        }}
        /* Back leaves the team pages in one tap, whatever was opened inside them (C14.2). */
        leave={`/app/campeonatos/${competition.id}/times/`}
        /* A page of its own, under the championship's Times: no bottom bar on a phone (C14.3). */
        bottomBar={false}
        actions={<ShareLineups source={{ kind: 'team', place: data.place, team }} />}
      >
        <TeamPage
          place={data.place}
          groupId={groupId}
          team={team}
          teams={teams}
          compared={compared}
          aba={aba}
          onTab={(next) => {
            void navigate({
              search: (previous) => ({ ...previous, aba: next }),
              replace: true,
              resetScroll: false,
            })
          }}
          data={{ squad: data.squad, bonds: data.bonds }}
          insights={data.insights}
          editable={data.editable}
          commit={data.commit}
          matches={<TeamGames team={team} championship={championship} />}
        />
      </Screen>
    </TeamNamesProvider>
  )
}
