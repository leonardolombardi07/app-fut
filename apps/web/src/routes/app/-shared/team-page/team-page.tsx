import { cardsOf, type BoardPick, type BoardTeam, type GroupId, type TeamId } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { Trash2, UserMinus } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture, type GroupInsights } from '@/lib/data'
import {
  ChemistryIcon,
  CompareIcon,
  LineupIcon,
  MatchesIcon,
  SideBySideIcon,
  StrengthsIcon,
  TeamSettingsIcon,
} from '../destination-icons'
import { LineupEditor } from '../lineup-editor/lineup-editor'
import { TeamFormations } from '../lineup-editor/team-formations'
import { TeamPageLink, type BoardPlace } from '../team-board/board-place'
import { emptied, reformed, type Edit } from '../team-board/team-actions'
import { ComparePlayers, CompareWith, TeamComparison } from './team-compare'
import { PositionNote, PositionTips } from './position-tips'
import { TeamColours } from './team-colours'
import { TeamChemistry, TeamSettings, TeamStrengths } from './team-details'
import { type TeamPageData } from './team-page-data'
import { type TeamTab } from './team-search'
import { useTeamName } from '@/lib/team-label'

/**
 * One team's page, a pelada day's or a championship's, one tab at a time:
 * its lineup on the pitch first (beside another team's, to compare), then
 * what it is made of, what it played and, for who edits it, its settings.
 * The route frames it in its `Screen` and owns the address; what only one
 * place has (a day's matches) comes as a slot.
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
  /** Stores the teams; resolves `false` when refused. */
  commit: (edit: Edit) => Promise<boolean>
  /** What the team played, where there is a list of it. Absent: no such tab. */
  matches?: ReactNode
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const navigate = useNavigate()
  const titleId = useId()

  /* Compared, the two teams' numbers side by side stand for each one's own. */
  const tabs: readonly TabItem<TeamTab>[] = [
    {
      value: 'escalacao',
      label: intl.formatMessage({ id: 'teamPage.tab.lineup' }),
      icon: <LineupIcon className="size-4" />,
    },
    ...(compared
      ? [
          {
            value: 'lado-a-lado' as const,
            label: intl.formatMessage({ id: 'teamPage.tab.numbers' }),
            icon: <SideBySideIcon className="size-4" />,
          },
        ]
      : [
          {
            value: 'atributos' as const,
            label: intl.formatMessage({ id: 'teamPage.tab.strengths' }),
            icon: <StrengthsIcon className="size-4" />,
          },
          {
            value: 'entrosamento' as const,
            label: intl.formatMessage({ id: 'teamPage.tab.chemistry' }),
            icon: <ChemistryIcon className="size-4" />,
          },
          ...(matches === undefined
            ? []
            : [
                {
                  value: 'partidas' as const,
                  label: intl.formatMessage({ id: 'teamPage.tab.matches' }),
                  icon: <MatchesIcon className="size-4" />,
                },
              ]),
        ]),
    {
      value: 'jogadores',
      label: intl.formatMessage({ id: 'teamPage.tab.compare' }),
      icon: <CompareIcon className="size-4" />,
    },
    ...(editable
      ? [
          {
            value: 'ajustes' as const,
            label: intl.formatMessage({ id: 'teamPage.tab.settings' }),
            icon: <TeamSettingsIcon className="size-4" />,
            testId: 'team-tab-settings',
          },
        ]
      : []),
  ]
  const first = 'escalacao'
  const tab = tabs.some((item) => item.value === aba) && aba !== undefined ? aba : first
  /* Carried by the team switch, so another team opens on the same tab. */
  const kept = tab === first ? undefined : tab

  /* For the controls that only report a refusal: they need not wait for it. */
  function store(edit: Edit): void {
    void commit(edit)
  }

  /* The pitch's own controls, for whichever team is shown. */
  function badge(row: BoardTeam) {
    return <TeamColours team={row} teams={teams} onEdit={store} tone="onPitch" />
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

  /*
   * Deleted, the page has nothing left to show: back to the board, where the
   * toast offers to bring it back. A day's board drops the team at once, so it goes now; a
   * championship's waits for the answer, which refuses a team that has games
   * (it withdraws instead), and then the page stays.
   */
  async function remove(): Promise<void> {
    const saved = commit({
      teams: teams.filter((row) => row.id !== team.id),
      removed: { id: 'removed.team', values: { team: teamName(team) } },
    })
    if (place.kind === 'session') {
      void navigate({ to: '/app/pelada/$sessionId/times', params: { sessionId: place.sessionId } })
      return
    }
    if (!(await saved)) return
    void navigate({
      to: '/app/campeonatos/$competitionId/times',
      params: { competitionId: place.competitionId },
    })
  }

  const lineup = (
    <LineupEditor
      key={compared ? `${team.id}:${compared.id}` : team.id}
      teams={teams}
      {...(compared ? { hiddenTeams } : { focusId: team.id })}
      squad={data.squad}
      bonds={data.bonds}
      insights={insights}
      sessionId={data.sessionId}
      onEdit={editable ? store : undefined}
      quickCompare
      selectionNote={note}
      teamMenu={tips}
      teamBadge={editable ? badge : undefined}
    />
  )

  return (
    /* Laid out by the room it gets, which a panel opened beside it takes away. */
    <div className="@container/team flex min-w-0 flex-col gap-3" data-testid="team-page">
      {/* One row that scrolls sideways on a phone, so the tabs stay near the top. */}
      <div className="scroll-strip -mx-1 flex min-w-0 items-center gap-1.5 overflow-x-auto px-1 @4xl/team:flex-wrap @4xl/team:gap-x-4 @4xl/team:overflow-visible">
        <nav
          aria-label={intl.formatMessage({ id: 'team.switch' })}
          className="flex shrink-0 items-center gap-1.5"
        >
          {teams.map((row) => (
            <TeamPageLink
              key={row.id}
              place={place}
              teamId={row.id}
              tab={kept}
              replace
              aria-current={row.id === team.id ? 'page' : undefined}
              data-testid={`team-switch-${row.id}`}
              className={cn(chipClass(row.id === team.id), 'shrink-0')}
            >
              <TeamBadge
                colours={row.colours}
                picture={teamPicture(row)}
                name={teamName(row)}
                size="sm"
                className="size-4 rounded-full"
              />
              {teamName(row)}
            </TeamPageLink>
          ))}
        </nav>
        <CompareWith place={place} team={team} teams={teams} compared={compared?.id} tab={kept} />
      </div>
      <Tabs
        label={intl.formatMessage({ id: 'teamPage.tabs' })}
        value={tab}
        items={tabs}
        /*
         * At least a screen tall, so a shorter tab cannot pull the page up from
         * under the tab bar: switching keeps the reader where they were.
         */
        className="min-h-dvh"
        onValueChange={(next) => {
          onTab(next === first ? undefined : next)
        }}
      >
        <TabPanel value="escalacao">
          <h2 className="sr-only">
            <FormattedMessage id="team.lineup" />
          </h2>
          {/* Wide, the formations stand beside the pitch and its bench; narrower, under them. */}
          {editable && !compared ? (
            <div className="grid grid-cols-1 items-start gap-6 @6xl/team:grid-cols-4">
              <div className="min-w-0 @6xl/team:col-span-3">{lineup}</div>
              <section
                aria-labelledby={`${titleId}-formations`}
                className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border p-4"
              >
                <h3 id={`${titleId}-formations`} className="font-semibold">
                  <FormattedMessage id="teamPage.formations.title" />
                </h3>
                <TeamFormations
                  team={team}
                  onChange={(next) => {
                    store(reformed(teams, next))
                  }}
                />
              </section>
            </div>
          ) : (
            lineup
          )}
        </TabPanel>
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
        {editable ? (
          <TabPanel value="ajustes">
            <div className="grid grid-cols-1 items-start gap-6 @3xl/team:grid-cols-2 @3xl/team:gap-10">
              <section
                aria-labelledby={`${titleId}-settings`}
                className="flex min-w-0 flex-col gap-4"
              >
                <h2 id={`${titleId}-settings`} className="font-semibold">
                  <FormattedMessage id="teamPage.settings.title" />
                </h2>
                <TeamSettings
                  key={team.id}
                  team={team}
                  teams={teams}
                  groupId={groupId}
                  onEdit={store}
                />
              </section>
              <section
                aria-labelledby={`${titleId}-danger`}
                className="flex min-w-0 flex-col gap-4 rounded-2xl border border-danger p-4"
                data-testid="team-danger"
              >
                <h2 id={`${titleId}-danger`} className="font-semibold text-danger">
                  <FormattedMessage id="teamPage.danger.title" />
                </h2>
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-text-muted">
                    <FormattedMessage id="teamPage.danger.empty.hint" />
                  </p>
                  <Button
                    variant="secondary"
                    className="self-start"
                    disabled={cardsOf(team).length === 0}
                    data-testid="team-page-empty"
                    onClick={() => {
                      const edit = emptied(teams, team)
                      if (edit) {
                        store({
                          ...edit,
                          removed: { id: 'removed.team.emptied', values: { team: teamName(team) } },
                        })
                      }
                    }}
                  >
                    <UserMinus aria-hidden="true" className="size-4" />
                    <FormattedMessage id="board.team.empty" />
                  </Button>
                </div>
                <div className="flex flex-col gap-2 border-t border-border pt-4">
                  <p className="text-sm text-text-muted">
                    <FormattedMessage id="teamPage.danger.remove.hint" />
                  </p>
                  <Button
                    variant="danger"
                    className="self-start"
                    data-testid="team-page-remove"
                    onClick={() => {
                      void remove()
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    <FormattedMessage id="team.remove" />
                  </Button>
                </div>
              </section>
            </div>
          </TabPanel>
        ) : null}
      </Tabs>
    </div>
  )
}
