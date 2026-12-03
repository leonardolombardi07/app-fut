import { TeamId, type BoardPick, type BoardTeam, type Session } from '@repo/domain'
import { z } from 'zod'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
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
import { PositionNote, PositionTips } from './-index/position-tips'
import { TeamColours } from './-index/team-colours'
import { TeamChemistry, TeamMatches, TeamSettings, TeamStrengths } from './-index/team-details'
import { pageHead } from '@/lib/head'

/* What the team is made of, one view at a time. In the address, so a view can be shared. */
const TeamTab = z.enum(['atributos', 'entrosamento', 'partidas', 'lado-a-lado', 'jogadores'])
type TeamTab = z.infer<typeof TeamTab>

/* A stale link to a team that is gone still opens the page, without the comparison. */
const Search = z.object({
  /** Another team of the day, shown beside this one. */
  com: TeamId.optional().catch(undefined),
  aba: TeamTab.optional().catch(undefined),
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
  const { com, aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const team = teams.find((row) => row.id === teamId)
  if (!team) return <NotFound />
  const compared = com === teamId ? undefined : teams.find((row) => row.id === com)

  /* Compared, the two teams' numbers side by side stand for each one's own. */
  const tabs: readonly TabItem<TeamTab>[] = compared
    ? [
        { value: 'lado-a-lado', label: intl.formatMessage({ id: 'teamPage.tab.numbers' }) },
        { value: 'jogadores', label: intl.formatMessage({ id: 'teamPage.tab.compare' }) },
      ]
    : [
        { value: 'atributos', label: intl.formatMessage({ id: 'teamPage.tab.strengths' }) },
        { value: 'entrosamento', label: intl.formatMessage({ id: 'teamPage.tab.chemistry' }) },
        { value: 'partidas', label: intl.formatMessage({ id: 'teamPage.tab.matches' }) },
        { value: 'jogadores', label: intl.formatMessage({ id: 'teamPage.tab.compare' }) },
      ]
  const first = tabs[0]?.value ?? 'atributos'
  const tab = tabs.some((item) => item.value === aba) && aba !== undefined ? aba : first

  const editable = day.can('board.operate') && session.status !== 'cancelled'
  function commit(edit: Edit): void {
    void editTeams({
      sessionId: session.id,
      before: teams,
      after: edit.teams,
      label: edit.label,
    })
  }

  /* The pitch's own controls, for whichever team is shown. */
  function badge(row: BoardTeam) {
    return <TeamColours team={row} teams={teams} onEdit={commit} tone="onPitch" />
  }
  function tips(row: BoardTeam) {
    return <PositionTips team={row} squad={day.squad} editable={editable} />
  }
  function note(pick: BoardPick) {
    const row = teams.find((candidate) => candidate.id === pick.teamId)
    return row ? <PositionNote team={row} squad={day.squad} playerId={pick.playerId} /> : null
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
        {/* The left column holds the team's settings: without them, the switches sit on top. */}
        <div
          className={cn('flex flex-col gap-4', editable && '@4xl:grid @4xl:grid-cols-3 @4xl:gap-6')}
          data-testid="team-page"
        >
          <aside className={cn('contents', editable && '@4xl:flex @4xl:flex-col @4xl:gap-4')}>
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
              <div className="order-last @4xl:order-none">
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
          <div className={cn('min-w-0', editable && '@4xl:col-span-2')}>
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
                quickCompare
                selectionNote={note}
                teamMenu={tips}
                teamBadge={editable ? badge : undefined}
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
                quickCompare
                selectionNote={note}
                teamMenu={tips}
                teamBadge={editable ? badge : undefined}
              />
            )}
          </div>
        </div>
      </div>
      <Tabs
        label={intl.formatMessage({ id: 'teamPage.tabs' })}
        value={tab}
        items={tabs}
        /*
         * At least a screen tall, so a shorter tab cannot pull the page up from
         * under the tab bar: switching keeps the reader where they were.
         */
        className="@container min-h-dvh"
        onValueChange={(next) => {
          void navigate({
            search: (previous) => ({ ...previous, aba: next === first ? undefined : next }),
            replace: true,
            resetScroll: false,
          })
        }}
      >
        {compared ? (
          <TabPanel value="lado-a-lado">
            <TeamComparison teams={[team, compared]} day={day} />
          </TabPanel>
        ) : (
          <>
            <TabPanel value="atributos">
              <TeamStrengths team={team} day={day} />
            </TabPanel>
            <TabPanel value="entrosamento">
              <TeamChemistry team={team} day={day} />
            </TabPanel>
            <TabPanel value="partidas">
              <TeamMatches team={team} day={day} />
            </TabPanel>
          </>
        )}
        <TabPanel value="jogadores">
          <ComparePlayers
            key={compared ? `${team.id}:${compared.id}` : team.id}
            teams={compared ? [team, compared] : [team]}
            day={day}
          />
        </TabPanel>
      </Tabs>
    </Screen>
  )
}
