import { TeamId, type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { editTeams, useGroup, useSession } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { TeamPage } from '../../../../-shared/team-page/team-page'
import { TeamSearch } from '../../../../-shared/team-page/team-search'
import { ShareLineups } from '../../../../-shared/share/share-lineups'
import { useSessionAccess } from '../../-shared/use-session-access'
import { useSessionDay } from '../../-shared/use-session-day'
import { TeamMatches } from './-index/team-matches'
import { pageHead } from '@/lib/head'
import { sessionTeamName } from '@/lib/team-label'
import { TeamNamesProvider } from '../../../../-shared/team-names'

export const Route = createFileRoute('/app/pelada/$sessionId/times/$teamId/')({
  params: { parse: (raw) => ({ teamId: TeamId.parse(raw.teamId) }) },
  head: () => pageHead({ title: 'meta.session.team.title' }),
  validateSearch: TeamSearch,
  component: TeamScreen,
})

function TeamScreen() {
  const { sessionId, teamId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <GuardedTeam session={session} teamId={teamId} />
}

/* A team page is levels, attributes and who knows whom: the group's only. */
function GuardedTeam({ session, teamId }: { session: Session; teamId: TeamId }) {
  return useSessionAccess(session) === 'member' ? (
    <Team session={session} teamId={teamId} />
  ) : (
    <NotFound />
  )
}

function Team({ session, teamId }: { session: Session; teamId: TeamId }) {
  const intl = useIntl()
  const group = useGroup(session.groupId)
  const format = useFormat()
  const day = useSessionDay(session)
  const teams = day.play.teams
  const { com, aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const team = teams.find((row) => row.id === teamId)
  if (!team) return <NotFound />
  const compared = com === teamId ? undefined : teams.find((row) => row.id === com)

  const editable = day.can('board.operate') && session.status !== 'cancelled'
  function commit(edit: Edit): Promise<boolean> {
    return editTeams({
      sessionId: session.id,
      before: teams,
      after: edit.teams,
      ...(edit.removed === undefined ? {} : { removed: edit.removed }),
    })
  }

  return (
    <TeamNamesProvider place={{ kind: 'session', teams }}>
      <Screen
        group={group}
        title={sessionTeamName(intl, teams, team)}
        kicker={intl.formatMessage(
          { id: 'session.when' },
          { day: format.date(session.startsAt), time: format.time(session.startsAt) },
        )}
        back={{ to: '/app/pelada/$sessionId/times', params: { sessionId: session.id } }}
        /* Back leaves the team pages in one tap, whatever was opened inside them (C14.2). */
        leave={`/app/pelada/${session.id}/times/`}
        /* A page of its own, under the day's Times: no bottom bar on a phone (C14.3). */
        bottomBar={false}
        actions={
          <ShareLineups
            source={{ kind: 'team', place: { kind: 'session', sessionId: session.id }, team }}
          />
        }
      >
        <TeamPage
          place={{ kind: 'session', sessionId: session.id }}
          groupId={session.groupId}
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
          data={{ squad: day.squad, bonds: day.bonds, sessionId: session.id }}
          insights={day.insights}
          editable={editable}
          commit={commit}
          matches={<TeamMatches team={team} day={day} />}
        />
      </Screen>
    </TeamNamesProvider>
  )
}
