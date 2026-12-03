import { TeamId, type Session } from '@repo/domain'
import { z } from 'zod'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { TeamBadge } from '@/components/ui/team-badge'
import { editTeams, useGroup, useSession, teamPicture } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { useSessionAccess } from '../../-shared/use-session-access'
import { useSessionDay } from '../../-shared/use-session-day'
import { ComparePlayers, CompareWith, TeamComparison } from './-index/team-compare'
import { TeamSettings, TeamSummary } from './-index/team-details'
import { pageHead } from '@/lib/head'

/* A stale link to a team that is gone still opens the page, without the comparison. */
const Search = z.object({
  /** Another team of the day, shown beside this one. */
  com: TeamId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/pelada/$sessionId/times/$teamId/')({
  head: () => pageHead({ title: 'meta.session.team.title' }),
  params: { parse: (raw) => ({ teamId: TeamId.parse(raw.teamId) }) },
  validateSearch: Search,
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
  const { com } = Route.useSearch()
  const team = teams.find((row) => row.id === teamId)
  if (!team) return <NotFound />
  const compared = com === teamId ? undefined : teams.find((row) => row.id === com)

  const editable = day.can('board.operate') && session.status !== 'cancelled'
  function commit(edit: Edit): void {
    void editTeams({
      sessionId: session.id,
      before: teams,
      after: edit.teams,
      label: edit.label,
    })
  }

  return (
    <Screen
      group={group}
      title={team.name}
      kicker={intl.formatMessage(
        { id: 'session.when' },
        { day: format.date(session.startsAt), time: format.time(session.startsAt) },
      )}
      back={{ to: '/app/pelada/$sessionId/times', params: { sessionId: session.id } }}
    >
      {/* Laid out by the room it gets, which a panel opened beside it takes away. */}
      <div className="@container">
        <div
          className="flex flex-col gap-4 @5xl:grid @5xl:grid-cols-4 @5xl:gap-6"
          data-testid="team-page"
        >
          <aside className="contents @5xl:flex @5xl:flex-col @5xl:gap-4">
            <nav
              aria-label={intl.formatMessage({ id: 'team.switch' })}
              className="flex flex-wrap gap-1.5"
            >
              {teams.map((row) => (
                <Link
                  key={row.id}
                  to="/app/pelada/$sessionId/times/$teamId"
                  params={{ sessionId: session.id, teamId: row.id }}
                  aria-current={row.id === team.id ? 'page' : undefined}
                  data-testid={`team-switch-${row.id}`}
                  className={chipClass(row.id === team.id)}
                >
                  <TeamBadge
                    colours={row.colours}
                    picture={teamPicture(row)}
                    name={row.name}
                    size="sm"
                    className="size-4 rounded-full"
                  />
                  {row.name}
                </Link>
              ))}
            </nav>
            <CompareWith sessionId={session.id} team={team} teams={teams} compared={compared?.id} />
            {editable ? (
              <div className="order-last @5xl:order-none">
                <TeamSettings
                  key={team.id}
                  team={team}
                  teams={teams}
                  groupId={session.groupId}
                  onEdit={commit}
                />
              </div>
            ) : null}
          </aside>
          <div className="min-w-0 @5xl:col-span-3">
            <h2 className="sr-only">
              <FormattedMessage id="team.lineup" />
            </h2>
            {compared ? (
              /* Both teams side by side: everyone else out of sight, but still known to be busy. */
              <LineupEditor
                key={`${team.id}:${compared.id}`}
                teams={teams}
                hiddenTeams={
                  new Set(
                    teams.flatMap((row) =>
                      row.id === team.id || row.id === compared.id ? [] : [row.id],
                    ),
                  )
                }
                squad={day.squad}
                bonds={day.bonds}
                insights={day.insights}
                sessionId={session.id}
                onEdit={editable ? commit : undefined}
              />
            ) : (
              <LineupEditor
                key={team.id}
                teams={teams}
                focusId={team.id}
                squad={day.squad}
                bonds={day.bonds}
                insights={day.insights}
                sessionId={session.id}
                onEdit={editable ? commit : undefined}
              />
            )}
          </div>
        </div>
      </div>
      {compared ? (
        <TeamComparison teams={[team, compared]} day={day} />
      ) : (
        <TeamSummary team={team} day={day} />
      )}
      <ComparePlayers
        key={compared ? `${team.id}:${compared.id}` : team.id}
        teams={compared ? [team, compared] : [team]}
        day={day}
      />
    </Screen>
  )
}
