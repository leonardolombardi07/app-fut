import { type BoardPick, type BoardTeam, type GroupId, type TeamId } from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture, type GroupInsights } from '@/lib/data'
import { LineupEditor } from '../lineup-editor/lineup-editor'
import { TeamPageLink, type BoardPlace } from '../team-board/board-place'
import { type Edit } from '../team-board/team-actions'
import { ComparePlayers, CompareWith, TeamComparison } from './team-compare'
import { PositionNote, PositionTips } from './position-tips'
import { TeamColours } from './team-colours'
import { TeamChemistry, TeamSettings, TeamStrengths } from './team-details'
import { type TeamPageData } from './team-page-data'
import { type TeamTab } from './team-search'

/**
 * One team's page, a pelada day's or a championship's: its settings, its
 * lineup on the pitch (beside another team's, to compare), and what it is
 * made of, one tab at a time. The route frames it in its `Screen` and owns
 * the address; what only one place has (a day's matches) comes as a slot.
 */
export function TeamPage({
  place,
  groupId,
  team,
  teams,
  compared,
  aba,
  onTab,
  data,
  insights,
  editable,
  commit,
  matches,
}: {
  place: BoardPlace
  groupId: GroupId
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  /** Another team shown beside this one. */
  compared: BoardTeam | undefined
  /** The tab in the address. */
  aba: TeamTab | undefined
  /** Puts a tab in the address; `undefined` for the first one. */
  onTab: (tab: TeamTab | undefined) => void
  data: TeamPageData
  insights: GroupInsights
  editable: boolean
  commit: (edit: Edit) => void
  /** What the team played, where there is a list of it. Absent: no such tab. */
  matches?: ReactNode
}) {
  const intl = useIntl()

  /* Compared, the two teams' numbers side by side stand for each one's own. */
  const tabs: readonly TabItem<TeamTab>[] = compared
    ? [
        { value: 'lado-a-lado', label: intl.formatMessage({ id: 'teamPage.tab.numbers' }) },
        { value: 'jogadores', label: intl.formatMessage({ id: 'teamPage.tab.compare' }) },
      ]
    : [
        { value: 'atributos', label: intl.formatMessage({ id: 'teamPage.tab.strengths' }) },
        { value: 'entrosamento', label: intl.formatMessage({ id: 'teamPage.tab.chemistry' }) },
        ...(matches === undefined
          ? []
          : [
              {
                value: 'partidas' as const,
                label: intl.formatMessage({ id: 'teamPage.tab.matches' }),
              },
            ]),
        { value: 'jogadores', label: intl.formatMessage({ id: 'teamPage.tab.compare' }) },
      ]
  const first = tabs[0]?.value ?? 'atributos'
  const tab = tabs.some((item) => item.value === aba) && aba !== undefined ? aba : first

  /* The pitch's own controls, for whichever team is shown. */
  function badge(row: BoardTeam) {
    return <TeamColours team={row} teams={teams} onEdit={commit} tone="onPitch" />
  }
  function tips(row: BoardTeam) {
    return <PositionTips team={row} squad={data.squad} editable={editable} />
  }
  function note(pick: BoardPick) {
    const row = teams.find((candidate) => candidate.id === pick.teamId)
    return row ? <PositionNote team={row} squad={data.squad} playerId={pick.playerId} /> : null
  }
  /* Both teams side by side: everyone else out of sight, but still known to be busy. */
  const hiddenTeams: ReadonlySet<TeamId> | undefined = compared
    ? new Set(
        teams.flatMap((row) => (row.id === team.id || row.id === compared.id ? [] : [row.id])),
      )
    : undefined

  return (
    <>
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
                <TeamPageLink
                  key={row.id}
                  place={place}
                  teamId={row.id}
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
                </TeamPageLink>
              ))}
            </nav>
            <CompareWith place={place} team={team} teams={teams} compared={compared?.id} />
            {editable ? (
              <div className="order-last @4xl:order-none">
                <TeamSettings
                  key={team.id}
                  team={team}
                  teams={teams}
                  groupId={groupId}
                  onEdit={commit}
                />
              </div>
            ) : null}
          </aside>
          <div className={cn('min-w-0', editable && '@4xl:col-span-2')}>
            <h2 className="sr-only">
              <FormattedMessage id="team.lineup" />
            </h2>
            <LineupEditor
              key={compared ? `${team.id}:${compared.id}` : team.id}
              teams={teams}
              {...(compared ? { hiddenTeams } : { focusId: team.id })}
              squad={data.squad}
              bonds={data.bonds}
              insights={insights}
              sessionId={data.sessionId}
              onEdit={editable ? commit : undefined}
              quickCompare
              selectionNote={note}
              teamMenu={tips}
              teamBadge={editable ? badge : undefined}
            />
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
          onTab(next === first ? undefined : next)
        }}
      >
        {compared ? (
          <TabPanel value="lado-a-lado">
            <TeamComparison teams={[team, compared]} day={data} />
          </TabPanel>
        ) : (
          <>
            <TabPanel value="atributos">
              <TeamStrengths team={team} day={data} />
            </TabPanel>
            <TabPanel value="entrosamento">
              <TeamChemistry team={team} day={data} />
            </TabPanel>
            {matches === undefined ? null : <TabPanel value="partidas">{matches}</TabPanel>}
          </>
        )}
        <TabPanel value="jogadores">
          <ComparePlayers
            key={compared ? `${team.id}:${compared.id}` : team.id}
            teams={compared ? [team, compared] : [team]}
            day={data}
          />
        </TabPanel>
      </Tabs>
    </>
  )
}
