import {
  PlayerId,
  capPlayers,
  gamesRange,
  statsScopes,
  type GamesFilter,
  type GroupId,
  type StatsScope,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import {
  CalendarRange,
  LayoutDashboard,
  Sparkles,
  Swords,
  Table2,
  Trophy,
  UserRound,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { now, useGroup, useGroupInsights, useMemberships, usePlayers, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { Screen } from '../../../-shared/screen'
import { PlayerPanel, opened as nextOpen, type OpenPlayer } from '../../../-shared/player-panel'
import { PeekProvider } from '../../../-shared/player-peek'
import { BestTeam } from '../../../-shared/stats/best-team'
import { Duel } from '../../../-shared/stats/duel'
import { GamesControl } from '../../../-shared/stats/games-control'
import { GamesParam, gamesOf, gamesParamOf } from '../../../-shared/stats/games-filter'
import { Historic } from '../../../-shared/stats/historic'
import { type CardOrigin } from '../../../-shared/stats/highlight-card'
import { Highlights } from '../../../-shared/stats/highlights'
import { Leaderboards } from '../../../-shared/stats/leaderboards'
import { metricIds, type MetricId } from '../../../-shared/stats/metrics'
import { Overview } from '../../../-shared/stats/overview'
import {
  PeriodParam,
  paramOf,
  periodOf,
  rangeOf,
  samePeriod,
  searchOf,
  type Period,
} from '../../../-shared/stats/period'
import { PeriodSheet } from '../../../-shared/stats/period-sheet'
import { Personal } from '../../../-shared/stats/personal'
import { RankingPanel, type OpenRanking } from '../../../-shared/stats/ranking-panel'
import { ScopeParam, scopeOf, scopeParamOf } from '../../../-shared/stats/scope'
import { StatsTable } from '../../../-shared/stats/stats-table/stats-table'
import { useBoards, useMetricBoard } from '../../../-shared/stats/use-boards'
import { useStats } from '../../../-shared/stats/use-stats'
import { pageHead } from '@/lib/head'

const Tab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
type Tab = z.infer<typeof Tab>

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  periodo: PeriodParam.optional().catch(undefined),
  /** Peladas, championships or, without it, both. */
  escopo: ScopeParam.optional().catch(undefined),
  /** How many games a player needs; without it, the suggested minimum. */
  jogos: GamesParam.optional().catch(undefined),
  /** The column the table is sorted by, when a ranking opened it. */
  ordem: z.enum(metricIds).optional().catch(undefined),
  /** The two sides of the mano a mano. Without the first, it is the viewer. */
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/grupo/$groupId/estatisticas/')({
  head: () => pageHead({ title: 'meta.group.stats.title' }),
  validateSearch: Search,
  component: StatsScreen,
})

function StatsScreen() {
  const { groupId } = Route.useParams()
  return <Stats groupId={groupId} />
}

/** What is open beside the screen: one at a time, so they never stack. */
type Side = { kind: 'ranking'; ranking: OpenRanking } | { kind: 'player'; open: OpenPlayer }

/**
 * The screen, and beside it on a wide window the ranking someone opened, or
 * the player pressed in the table: a column they can widen, or open to the
 * whole screen, while the cards or the table stay in view. On a phone it
 * opens over them.
 */
function Stats({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const group = useGroup(groupId)
  const groupName = group?.name ?? ''
  const navigate = Route.useNavigate()
  const { aba, periodo, escopo, jogos, ordem, a, b } = Route.useSearch()
  const scope = scopeOf(escopo)
  const tab: Tab = aba ?? 'geral'
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const period = useMemo(() => periodOf(periodo, new Date(now())), [periodo])
  const viewer = useViewer()
  const format = useFormat()
  const players = usePlayers()
  /* Computed once here and passed down: every tab reads the same history. */
  const insights = useGroupInsights(groupId)
  const { stats, allTime, years, everPlayed, hasCompetitions } = useStats(
    groupId,
    insights,
    period,
    scope,
  )
  const [choosing, setChoosing] = useState(false)
  const memberships = useMemberships(groupId)
  const [side, setSide] = useState<Side>()
  /* The table full screen is kept here, so a player opened from it opens over it. */
  const [tableFull, setTableFull] = useState(false)
  const opened = side?.kind === 'ranking' ? side.ranking : undefined
  const openPlayer = side?.kind === 'player' ? side.open : undefined
  function openFromPage(playerId: PlayerId): void {
    setSide({ kind: 'player', open: nextOpen(openPlayer, playerId) })
  }
  function setOpened(ranking: OpenRanking | undefined): void {
    setSide(ranking === undefined ? undefined : { kind: 'ranking', ranking })
  }

  const gamesFilter = useMemo(() => gamesOf(jogos), [jogos])
  const needed = useMemo(() => gamesRange(gamesFilter, stats), [gamesFilter, stats])
  const minGames = needed.min
  /* The lists' statistics: without whoever the maximum leaves out. */
  const listed = useMemo(() => capPlayers(stats, needed.max), [stats, needed.max])
  const range = useMemo(
    () => rangeOf(period, new Date(now()), firstDayOf(stats.days[0]?.startsAt ?? undefined)),
    [period, stats.days],
  )

  const capNote =
    needed.max === undefined
      ? undefined
      : intl.formatMessage({ id: 'stats.games.capNote' }, { count: needed.max })
  const boards = useBoards(listed, players, minGames, capNote)
  /* "Você" is about one player, whom a cap must not take out of their own page. */
  const ownBoards =
    useBoards(listed === stats ? undefined : stats, players, minGames, undefined) ?? boards
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    listed,
    players,
    minGames,
    capNote,
  )
  const openBoard =
    opened?.kind === 'highlight' ? boards.find((board) => board.id === opened.id) : metricBoard

  function go(next: {
    aba?: Tab
    periodo?: Period
    scope?: StatsScope
    games?: GamesFilter
    ordem?: MetricId
    duel?: { a: PlayerId | undefined; b: PlayerId | undefined }
  }): void {
    const nextTab = next.aba ?? tab
    /* A player opened from the table belongs to it. */
    if (nextTab !== 'tabela') {
      setTableFull(false)
      if (side?.kind === 'player') setSide(undefined)
    }
    const sides = next.duel ?? { a, b }
    void navigate({
      search: {
        aba: nextTab === 'geral' ? undefined : nextTab,
        periodo: searchOf(next.periodo ?? period, new Date(now())),
        escopo: scopeParamOf(next.scope ?? scope),
        jogos: next.games === undefined ? jogos : gamesParamOf(next.games),
        ordem: next.ordem ?? (nextTab === 'tabela' ? ordem : undefined),
        a: nextTab === 'duelo' ? sides.a : undefined,
        b: nextTab === 'duelo' ? sides.b : undefined,
      },
      replace: true,
      resetScroll: false,
    })
  }

  if (!everPlayed) {
    return (
      <Screen group={group} title={intl.formatMessage({ id: 'stats.title' })}>
        <EmptyState
          title={intl.formatMessage({ id: 'stats.empty.title' })}
          description={intl.formatMessage({ id: 'stats.empty.hint' })}
        />
      </Screen>
    )
  }

  /* The current year first even before its first day is played: it is the default. */
  const thisYear = new Date(now()).getFullYear()
  const periods: readonly { period: Period; label: string }[] = [
    { period: { kind: 'year', year: thisYear }, label: String(thisYear) },
    { period: { kind: 'lastYear' }, label: intl.formatMessage({ id: 'stats.period.lastYear' }) },
    ...years
      .filter((year) => year < thisYear)
      .map((year) => ({ period: { kind: 'year', year } as const, label: String(year) })),
    { period: { kind: 'all' }, label: intl.formatMessage({ id: 'stats.period.all' }) },
  ]
  const rangeLabel =
    period.kind === 'range'
      ? intl.formatMessage(
          { id: 'stats.period.range' },
          { from: format.date(dayInstant(period.from)), to: format.date(dayInstant(period.to)) },
        )
      : undefined
  const scopeLabels: Record<StatsScope, string> = {
    all: intl.formatMessage({ id: 'stats.scope.all' }),
    sessions: intl.formatMessage({ id: 'stats.scope.sessions' }),
    competitions: intl.formatMessage({ id: 'stats.scope.competitions' }),
  }
  const onlyPeriod =
    rangeLabel ?? periods.find((option) => samePeriod(option.period, period))?.label ?? ''
  /* A card shared from one scope says so, or it would pass for the whole group. */
  const periodLabel = scope === 'all' ? onlyPeriod : `${onlyPeriod}${dot}${scopeLabels[scope]}`
  /* What a list read with a cap says about itself, so a shared card does not pass for the whole group. */
  const listsLabel =
    needed.max === undefined
      ? periodLabel
      : `${periodLabel}${dot}${intl.formatMessage({ id: 'stats.games.capLabel' }, { count: needed.max })}`
  const items: readonly TabItem<Tab>[] = [
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'stats.tab.overview' }),
      icon: <LayoutDashboard className="size-4" />,
      testId: 'stats-tab-overview',
    },
    {
      value: 'voce',
      label: intl.formatMessage({ id: 'stats.tab.me' }),
      icon: <UserRound className="size-4" />,
      testId: 'stats-tab-me',
    },
    {
      value: 'duelo',
      label: intl.formatMessage({ id: 'stats.tab.duel' }),
      icon: <Swords className="size-4" />,
      testId: 'stats-tab-duel',
    },
    {
      value: 'destaques',
      label: intl.formatMessage({ id: 'stats.tab.highlights' }),
      icon: <Sparkles className="size-4" />,
      testId: 'stats-tab-highlights',
    },
    {
      value: 'rankings',
      label: intl.formatMessage({ id: 'stats.tab.rankings' }),
      icon: <Trophy className="size-4" />,
      testId: 'stats-tab-rankings',
    },
    {
      value: 'tabela',
      label: intl.formatMessage({ id: 'stats.tab.table' }),
      icon: <Table2 className="size-4" />,
      testId: 'stats-tab-table',
    },
  ]
  const empty = stats.totals.days === 0
  /** Where a shared card leads: this screen, on the tab it came from and this period. */
  function originOf(from: Tab, more: Record<string, string> = {}): CardOrigin {
    const query = new URLSearchParams({
      aba: from,
      ...(periodo === undefined ? {} : { periodo }),
      ...(escopo === undefined ? {} : { escopo }),
      ...(jogos === undefined ? {} : { jogos }),
      ...more,
    })
    return {
      groupName,
      periodLabel: from === 'voce' || from === 'duelo' ? periodLabel : listsLabel,
      url: absoluteUrl(`/app/grupo/${groupId}/estatisticas?${query.toString()}`),
    }
  }

  /** One per tab that ranks, all bound to the same address. */
  function gamesControl(capped: boolean) {
    return (
      <GamesControl
        stats={stats}
        filter={gamesFilter}
        range={needed}
        capped={capped}
        onChange={(next) => {
          go({ games: next })
        }}
      />
    )
  }

  const first = a ?? viewer.playerId
  const duelOrigin = originOf('duelo', { a: first, ...(b === undefined ? {} : { b }) })

  /* A player opened from any tab takes this page's column, in place of a ranking. */
  return (
    <PeekProvider peek={openFromPage}>
      <div className="lg:flex lg:items-start">
        <div className="min-w-0 flex-1">
          <Screen group={group} title={intl.formatMessage({ id: 'stats.title' })}>
            <div className="flex flex-col gap-4">
              {/* Only a group with championship games has something to choose. */}
              {hasCompetitions ? (
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <div className="sm:w-80" data-testid="stats-scope">
                    <Segmented
                      label={intl.formatMessage({ id: 'stats.scope' })}
                      value={scope}
                      onValueChange={(next) => {
                        go({ scope: next })
                      }}
                      options={statsScopes.map((value) => ({ value, label: scopeLabels[value] }))}
                    />
                  </div>
                  <p className="text-sm text-text-muted">
                    <FormattedMessage id="stats.scope.hint" values={{ scope }} />
                  </p>
                </div>
              ) : null}
              <nav
                aria-label={intl.formatMessage({ id: 'stats.period' })}
                className="scroll-thin -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
              >
                {periods.map((option) => {
                  const active = samePeriod(option.period, period)
                  return (
                    <button
                      key={paramOf(option.period)}
                      type="button"
                      aria-pressed={active}
                      data-testid={`stats-period-${paramOf(option.period)}`}
                      className={chipClass(active)}
                      onClick={() => {
                        go({ periodo: option.period })
                      }}
                    >
                      {option.label}
                    </button>
                  )
                })}
                <button
                  type="button"
                  aria-pressed={period.kind === 'range'}
                  aria-haspopup="dialog"
                  data-testid="stats-period-custom"
                  className={chipClass(period.kind === 'range')}
                  onClick={() => {
                    setChoosing(true)
                  }}
                >
                  <CalendarRange aria-hidden="true" className="size-4" />
                  {rangeLabel ?? intl.formatMessage({ id: 'stats.period.custom' })}
                </button>
              </nav>
              <PeriodSheet
                open={choosing}
                onOpenChange={setChoosing}
                current={period}
                onApply={(next) => {
                  setChoosing(false)
                  go({ periodo: next })
                }}
              />

              <Tabs
                label={intl.formatMessage({ id: 'stats.tabs' })}
                value={tab}
                onValueChange={(next) => {
                  go({ aba: next })
                }}
                items={items}
              >
                {empty ? (
                  <div className="pt-4">
                    <EmptyState
                      title={intl.formatMessage({ id: 'stats.period.empty' })}
                      action={
                        <Button
                          variant="secondary"
                          onClick={() => {
                            go({ periodo: { kind: 'all' } })
                          }}
                        >
                          {intl.formatMessage({ id: 'stats.period.seeAll' })}
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <>
                    <TabPanel value="geral">
                      <Overview stats={stats} players={players} range={range} />
                    </TabPanel>
                    <TabPanel value="voce" className="@container flex flex-col gap-4">
                      {gamesControl(false)}
                      <Personal
                        stats={stats}
                        allTime={allTime}
                        players={players}
                        playerId={viewer.playerId}
                        minGames={minGames}
                        boards={ownBoards}
                        origin={originOf('voce')}
                        range={range}
                      />
                    </TabPanel>
                    <TabPanel value="duelo" className="@container flex flex-col gap-4">
                      {gamesControl(false)}
                      <Duel
                        stats={stats}
                        players={players}
                        minGames={minGames}
                        a={a ?? viewer.playerId}
                        b={b}
                        onChange={(duel) => {
                          go({ duel })
                        }}
                        origin={duelOrigin}
                      />
                    </TabPanel>
                    {/* Cards count columns by the room they get, which a ranking open beside them halves. */}
                    <TabPanel value="destaques" className="@container flex flex-col gap-4">
                      {gamesControl(true)}
                      <Highlights
                        boards={boards}
                        onOpenRanking={setOpened}
                        origin={originOf('destaques')}
                      >
                        {group === undefined ? null : (
                          <BestTeam
                            stats={listed}
                            players={players}
                            size={group.playersPerTeam}
                            minGames={minGames}
                            origin={originOf('destaques')}
                          />
                        )}
                      </Highlights>
                      <Historic stats={stats} players={players} origin={originOf('destaques')} />
                    </TabPanel>
                    <TabPanel value="rankings" className="@container flex flex-col gap-4">
                      {gamesControl(true)}
                      <Leaderboards
                        stats={listed}
                        players={players}
                        viewerId={viewer.playerId}
                        minGames={minGames}
                        onOpenRanking={setOpened}
                      />
                    </TabPanel>
                    <TabPanel value="tabela" className="flex flex-col gap-4">
                      {gamesControl(true)}
                      <StatsTable
                        key={ordem ?? 'goals'}
                        stats={listed.players}
                        players={players}
                        memberships={memberships}
                        minGames={minGames}
                        initialSort={ordem ?? 'goals'}
                        onOpenPlayer={(playerId) => {
                          setSide({ kind: 'player', open: nextOpen(openPlayer, playerId) })
                        }}
                        openId={openPlayer?.playerId}
                        fullscreen={tableFull}
                        onFullscreenChange={setTableFull}
                      />
                    </TabPanel>
                  </>
                )}
              </Tabs>
            </div>
          </Screen>
        </div>
        {openPlayer === undefined ? null : (
          <PlayerPanel
            key={openPlayer.playerId}
            groupId={groupId}
            insights={insights}
            playerId={openPlayer.playerId}
            view={openPlayer.view}
            onViewChange={(view) => {
              setSide({ kind: 'player', open: { playerId: openPlayer.playerId, view } })
            }}
            onClose={() => {
              setSide(undefined)
            }}
            initialTab="estatisticas"
            forceFull={tableFull}
          />
        )}
        {openBoard === undefined ? null : (
          <RankingPanel
            key={openBoard.id}
            board={openBoard}
            viewerId={viewer.playerId}
            periodLabel={listsLabel}
            onClose={() => {
              setOpened(undefined)
            }}
            {...(opened?.kind === 'metric'
              ? {
                  onOpenTable: () => {
                    const id = opened.id
                    setOpened(undefined)
                    go({ aba: 'tabela', ordem: id })
                  },
                }
              : {})}
          />
        )}
      </div>
    </PeekProvider>
  )
}

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

function firstDayOf(instant: string | undefined): Date | undefined {
  return instant === undefined ? undefined : new Date(instant)
}
