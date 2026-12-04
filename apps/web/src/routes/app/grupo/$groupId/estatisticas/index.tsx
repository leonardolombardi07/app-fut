import {
  PlayerId,
  TeamSize,
  capPlayers,
  displayName,
  pointsRate,
  formationText,
  gamesRange,
  type GamesFilter,
  type GroupId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ChevronRight,
  LayoutDashboard,
  ListOrdered,
  Sparkles,
  Table2,
  Trophy,
  UserRound,
} from 'lucide-react'
import {
  Fragment,
  Suspense,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import {
  now,
  useGroup,
  useGroupInsights,
  useMemberships,
  useNow,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Held } from '@/lib/held'
import { dot, space, unknownValue, versus } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { Screen } from '../../../-shared/screen'
import { PlayerPanel, opened as nextOpen, type OpenPlayer } from '../../../-shared/player-panel'
import { CompareIcon } from '../../../-shared/compare-icon'
import { PeekProvider, type SideRender } from '../../../-shared/player-peek'
import {
  BestTeam,
  shapeOf,
  teamBoardId,
  useTeamBoard,
  type TeamShape,
} from '../../../-shared/stats/best-team'
import { CompareFocus, defaultFocus, focusParam } from '../../../-shared/compare/focus'
import { useContenders } from '../../../-shared/compare/use-contenders'
import {
  GamesParam,
  automaticGames,
  gamesOf,
  gamesParamOf,
} from '../../../-shared/stats/games-filter'
import { Historic } from '../../../-shared/stats/historic'
import { type CardOrigin } from '../../../-shared/stats/highlight-card'
import { Highlights } from '../../../-shared/stats/highlights'
import { Leaderboards } from '../../../-shared/stats/leaderboards'
import { metricIds, type MetricId } from '../../../-shared/stats/metric-ids'
import { Overview } from '../../../-shared/stats/overview'
import {
  PeriodParam,
  defaultPeriod,
  periodOf,
  quickRange,
  rangeOf,
  samePeriod,
  searchOf,
  type Period,
} from '../../../-shared/stats/period'
import { Personal } from '../../../-shared/stats/personal'
import { RankingPanel, type OpenRanking } from '../../../-shared/stats/ranking-panel'
import {
  CompetitionsParam,
  SessionsParam,
  WeekdaysParam,
  allSources,
  sourcesOf,
  sourcesParams,
  type Sources,
} from '../../../-shared/stats/scope'
import { SourcesSplit } from '../../../-shared/stats/sources-split'
import { StatsFilters, useSourcesLabel } from '../../../-shared/stats/stats-filters'
import { StatsTable } from '../../../-shared/stats/stats-table/stats-table'
import { useBoards, useMetricBoard } from '../../../-shared/stats/use-boards'
import { useStats } from '../../../-shared/stats/use-stats'
import { pageHead } from '@/lib/head'
import { onDemand } from '@/lib/on-demand'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { TabHeader, useScrolledPast } from './-index/tab-header'
import { You } from './-index/you'
import { YouView, youViewParam } from './-index/you-view'
import { StatsSkeleton } from './-index/stats-skeleton'

const Tab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
type Tab = z.infer<typeof Tab>

/**
 * The tabs that rank everybody, where who has played enough is a choice.
 * Você and the duel are about chosen players: they read the default minimum.
 */
const duel = onDemand(() => import('./-index/duel-tab').then((module) => module.DuelTab))
const preloadDuel = duel.preload

/** Mano a mano, its radar and its ties load with the tab, not with the screen. */
const DuelTab = duel.Component

const ranks: ReadonlySet<Tab> = new Set(['destaques', 'rankings', 'tabela'])

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  /** Você's own view: its summary or, with `jogos`, the viewer's games one by one. */
  ver: YouView.optional().catch(undefined),
  periodo: PeriodParam.optional().catch(undefined),
  /** Which peladas, championships and weekdays count; each left out means all. */
  peladas: SessionsParam.optional().catch(undefined),
  campeonatos: CompetitionsParam.optional().catch(undefined),
  dias: WeekdaysParam.optional().catch(undefined),
  /** How many games a player needs; without it, the suggested minimum. */
  jogos: GamesParam.optional().catch(undefined),
  /** The column the table is sorted by, when a ranking opened it. */
  ordem: z.enum(metricIds).optional().catch(undefined),
  /** The two sides of the mano a mano. Without the first, it is the viewer. */
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
  /** What the mano a mano compares; without it, both. */
  foco: CompareFocus.optional().catch(undefined),
  /** The best team's players on the pitch; without it, the group's usual team. */
  jogadores: TeamSize.optional().catch(undefined),
  /** The best team's formation, as "3-2-1"; without it, the usual one for its size. */
  formacao: z.string().max(20).optional().catch(undefined),
})

export const Route = createFileRoute('/app/grupo/$groupId/estatisticas/')({
  head: () => pageHead({ title: 'meta.group.stats.title' }),
  validateSearch: Search,
  component: StatsScreen,
})

function StatsScreen() {
  const { groupId } = Route.useParams()
  const intl = useIntl()
  const group = useGroup(groupId)
  return (
    <Suspense
      fallback={<StatsSkeleton group={group} title={intl.formatMessage({ id: 'stats.title' })} />}
    >
      <Stats groupId={groupId} />
    </Suspense>
  )
}

/** What is open beside the screen: one at a time, so they never stack. */
type Side =
  | { kind: 'ranking'; ranking: OpenRanking }
  | { kind: 'player'; open: OpenPlayer }
  /* What a number opens: the days behind it, a day. */
  | { kind: 'view'; key: string; render: SideRender }

/**
 * The screen, and beside it on a wide window the ranking someone opened, or
 * the player pressed in the table: a column they can widen, or open to the
 * whole screen, while the cards or the table stay in view. On a phone it
 * opens over them.
 */
function Stats({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const at = useNow()
  const group = useGroup(groupId)
  const groupName = group?.name ?? ''
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  /*
   * The tabs and filters answer a press at once from `search`; what they
   * lead to is computed and drawn from `drawn`, in the background, while the
   * view before stays on screen (see `Tabs`). Input never waits for a table.
   */
  const drawn = useDeferredValue(search)
  const drawing = drawn !== search
  const {
    aba,
    ver,
    periodo,
    peladas,
    campeonatos,
    dias,
    jogos,
    ordem,
    a,
    b,
    foco,
    jogadores,
    formacao,
  } = search
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const sources = useMemo(
    () => sourcesOf({ peladas, campeonatos, dias }),
    [peladas, campeonatos, dias],
  )
  const tab: Tab = aba ?? 'geral'
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const period = useMemo(() => periodOf(periodo, new Date(now())), [periodo])
  const viewer = useViewer()
  /* Just under the tabs and filters: once it is gone, the header tells the tab instead. */
  const headingEnd = useRef<HTMLDivElement>(null)
  const condense = useScrolledPast(headingEnd)
  const format = useFormat()
  const players = usePlayers()
  /* Computed once here and passed down: every tab reads the same history. */
  const insights = useGroupInsights(groupId)
  const drawnPeriod = useMemo(() => periodOf(drawn.periodo, new Date(now())), [drawn.periodo])
  const drawnSources = useMemo(
    () => sourcesOf({ peladas: drawn.peladas, campeonatos: drawn.campeonatos, dias: drawn.dias }),
    [drawn.peladas, drawn.campeonatos, drawn.dias],
  )
  const { stats, input, allTime, years, everPlayed, options } = useStats(
    groupId,
    insights,
    drawnPeriod,
    drawnSources,
  )
  const sourcesLabel = useSourcesLabel(sources, options)
  const memberships = useMemberships(groupId)
  const { standing } = useStanding(groupId, viewer.playerId)
  /* Attributes are the group's: the duel shows them to its people only, as /comparar does. */
  const contenders = useContenders(groupId, insights)
  const [side, setSide] = useState<Side>()
  /*
   * Fetched a while after the screen is drawn, once the browser is idle, so
   * the duel tab opens at once when asked for without competing with the rest.
   */
  useEffect(() => {
    let idle: number | undefined
    const timer = setTimeout(() => {
      /* Safari has no idle callback: the pause stands in for it. */
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(preloadDuel)
      else preloadDuel()
    }, 2000)
    return () => {
      clearTimeout(timer)
      if (idle !== undefined) cancelIdleCallback(idle)
    }
  }, [])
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
  function openView(key: string, render: SideRender): void {
    setSide({ kind: 'view', key, render })
  }

  const usualSize = group?.playersPerTeam
  const teamShape = useMemo(
    () => (usualSize === undefined ? undefined : shapeOf(jogadores ?? usualSize, formacao)),
    [jogadores, formacao, usualSize],
  )

  const ranking = ranks.has(tab)
  /* Kept in the address for the tabs that rank, and not read by the others. */
  const gamesFilter = useMemo(() => (ranking ? gamesOf(jogos) : automaticGames), [ranking, jogos])
  const drawnRanking = ranks.has(drawn.aba ?? 'geral')
  const drawnGames = useMemo(
    () => (drawnRanking ? gamesOf(drawn.jogos) : automaticGames),
    [drawnRanking, drawn.jogos],
  )
  const needed = useMemo(() => gamesRange(drawnGames, stats), [drawnGames, stats])
  const minGames = needed.min
  /* The lists' statistics: without whoever the maximum leaves out. */
  const listed = useMemo(() => capPlayers(stats, needed.max), [stats, needed.max])
  const range = useMemo(
    () => rangeOf(drawnPeriod, new Date(now()), firstDayOf(stats.days[0]?.startsAt ?? undefined)),
    [drawnPeriod, stats.days],
  )

  const capNote =
    needed.max === undefined
      ? undefined
      : intl.formatMessage({ id: 'stats.games.capNote' }, { count: needed.max })
  /* Off the tabs that rank there is no cap, so "Você" never loses its own player. */
  const boards = useBoards(listed, players, minGames, capNote)
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    listed,
    players,
    minGames,
    capNote,
  )
  const teamOpen = opened?.kind === 'highlight' && opened.id === teamBoardId
  const teamBoard = useTeamBoard(listed, players, minGames, teamOpen)
  const openBoard =
    opened?.kind === 'highlight'
      ? teamOpen
        ? teamBoard
        : boards.find((board) => board.id === opened.id)
      : metricBoard

  function go(next: {
    aba?: Tab
    ver?: YouView
    periodo?: Period
    sources?: Sources
    games?: GamesFilter
    ordem?: MetricId
    duel?: { a: PlayerId | undefined; b: PlayerId | undefined }
    focus?: CompareFocus
    team?: TeamShape
  }): void {
    const nextTab = next.aba ?? tab
    /* A player opened from the table belongs to it. */
    if (nextTab !== 'tabela') {
      setTableFull(false)
      if (side?.kind === 'player') setSide(undefined)
    }
    const sides = next.duel ?? { a, b }
    const team = next.team ?? teamShape
    /* The usual team leaves the address clean; the highlights' own search goes with the tab. */
    const custom =
      nextTab === 'destaques' && team !== undefined && usualSize !== undefined
        ? searchOfShape(team, usualSize)
        : {}
    void navigate({
      search: {
        aba: nextTab === 'geral' ? undefined : nextTab,
        /* Você's view stays through a change of period or filter, and goes with the tab. */
        ver: nextTab === 'voce' ? youViewParam(next.ver ?? ver ?? 'resumo') : undefined,
        periodo: searchOf(next.periodo ?? period, new Date(now())),
        ...sourcesParams(next.sources ?? sources),
        jogos: next.games === undefined ? jogos : gamesParamOf(next.games),
        ordem: next.ordem ?? (nextTab === 'tabela' ? ordem : undefined),
        a: nextTab === 'duelo' ? sides.a : undefined,
        b: nextTab === 'duelo' ? sides.b : undefined,
        foco: nextTab === 'duelo' ? focusParam(next.focus ?? foco ?? defaultFocus) : undefined,
        ...custom,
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
  const thisYear = new Date(at).getFullYear()
  const periods: readonly { period: Period; label: string }[] = [
    { period: { kind: 'year', year: thisYear }, label: String(thisYear) },
    /* The month just played and the one before: what people ask about after a game day. */
    {
      period: quickRange('thisMonth', new Date(at)),
      label: intl.formatMessage({ id: 'stats.period.thisMonth' }),
    },
    {
      period: quickRange('lastMonth', new Date(at)),
      label: intl.formatMessage({ id: 'stats.period.lastMonth' }),
    },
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
  const onlyPeriod =
    periods.find((option) => samePeriod(option.period, period))?.label ?? rangeLabel ?? ''
  /* A card shared from a selection says so, or it would pass for the whole group. */
  const periodLabel = sourcesLabel === undefined ? onlyPeriod : `${onlyPeriod}${dot}${sourcesLabel}`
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
      icon: <CompareIcon className="size-4" />,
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
  /*
   * When the filters leave only one side and the period has none of it, say
   * which: "no championship" is an answer, an empty screen is a puzzle.
   */
  const emptyTitle: MessageKey =
    sources.sessions.kind === 'none' && options.competitions.length === 0
      ? 'stats.sources.competitions.none'
      : sources.competitions.kind === 'none' && options.sessions.length === 0
        ? 'stats.sources.sessions.none'
        : 'stats.period.empty'
  /** Where a shared card leads: this screen, on the tab it came from and this period. */
  function originOf(from: Tab, more: Record<string, string> = {}): CardOrigin {
    const query = new URLSearchParams({
      aba: from,
      ...(periodo === undefined ? {} : { periodo }),
      ...(peladas === undefined ? {} : { peladas }),
      ...(campeonatos === undefined ? {} : { campeonatos }),
      ...(dias === undefined ? {} : { dias }),
      /* Only the tabs that rank read it. */
      ...(jogos === undefined || !ranks.has(from) ? {} : { jogos }),
      ...(from === 'destaques' && jogadores !== undefined ? { jogadores: String(jogadores) } : {}),
      ...(from === 'destaques' && formacao !== undefined ? { formacao } : {}),
      ...more,
    })
    return {
      groupName,
      periodLabel: from === 'voce' || from === 'duelo' ? periodLabel : listsLabel,
      url: absoluteUrl(`/app/grupo/${groupId}/estatisticas?${query.toString()}`),
    }
  }

  const today = new Date(at)
  function filtersBar(summary: boolean | 'wide') {
    return (
      <StatsFilters
        summary={summary}
        period={{
          value: period,
          options: periods,
          label: onlyPeriod,
          fallback: defaultPeriod(today),
          onChange: (next) => {
            go({ periodo: next })
          },
        }}
        sources={{
          value: sources,
          options,
          onChange: (next) => {
            go({ sources: next })
          },
        }}
        {...(ranking
          ? {
              games: {
                stats,
                filter: gamesFilter,
                range: needed,
                onChange: (next) => {
                  go({ games: next })
                },
              },
            }
          : {})}
        onClear={() => {
          go({
            periodo: defaultPeriod(today),
            sources: allSources,
            ...(ranking ? { games: automaticGames } : {}),
          })
        }}
      />
    )
  }

  const first = a ?? viewer.playerId
  const tabLabel = items.find((item) => item.value === tab)?.label ?? ''
  /** How each tab names itself in the condensed header. */
  function heading(): { kicker: string; title: ReactNode } {
    switch (tab) {
      case 'voce': {
        const me = players.get(viewer.playerId)
        const row = stats.players.get(viewer.playerId)
        const rate = row === undefined ? null : pointsRate(row)
        return {
          kicker: `${tabLabel}${dot}${periodLabel}`,
          title: (
            <>
              {me === undefined ? null : <PlayerAvatar player={me} size="sm" zoomable={false} />}
              <span className="truncate">{me === undefined ? tabLabel : displayName(me)}</span>
              {row === undefined ? null : (
                <span className="hidden truncate font-sans text-sm font-normal text-text-muted normal-case lg:inline">
                  {intl.formatMessage(
                    { id: 'stats.condensed.you' },
                    {
                      games: row.games,
                      goals: row.goals,
                      rate: rate === null ? unknownValue : format.percent(rate),
                    },
                  )}
                </span>
              )}
            </>
          ),
        }
      }
      case 'duelo': {
        const left = players.get(first)
        const right = b === undefined ? undefined : players.get(b)
        return {
          kicker: `${tabLabel}${dot}${periodLabel}`,
          title: (
            <>
              {left === undefined ? null : (
                <PlayerAvatar player={left} size="sm" zoomable={false} />
              )}
              <span className="truncate">
                {left === undefined ? '' : displayName(left)}
                {space}
                <span className="text-text-muted">{versus}</span>
                {space}
                {right === undefined ? '' : displayName(right)}
              </span>
              {right === undefined ? null : (
                <PlayerAvatar player={right} size="sm" zoomable={false} />
              )}
            </>
          ),
        }
      }
      case 'geral':
      case 'destaques':
      case 'rankings':
      case 'tabela':
        return { kicker: ranking ? listsLabel : periodLabel, title: tabLabel }
    }
  }
  const { kicker: condensedKicker, title: condensedTitle } = heading()
  const condensed = condense ? (
    <TabHeader
      tab={tab}
      items={items}
      onTabChange={(next) => {
        go({ aba: next })
        /* Another tab starts at its beginning, under the tabs. */
        window.scrollTo({ top: 0 })
      }}
      kicker={condensedKicker}
      /* Who counts is asked while reading the lists too: the help stays once scrolled, where there is room. */
      filters={filtersBar('wide')}
    >
      {condensedTitle}
    </TabHeader>
  ) : undefined
  const duelOrigin = originOf('duelo', {
    a: first,
    ...(b === undefined ? {} : { b }),
    ...(foco === undefined ? {} : { foco }),
  })

  /* A player opened from any tab takes this page's column, in place of a ranking. */
  return (
    <PeekProvider peek={openFromPage} side={openView}>
      <div className="lg:flex lg:items-start">
        <div className="min-w-0 flex-1">
          <Screen
            group={group}
            title={intl.formatMessage({ id: 'stats.title' })}
            condensed={condensed}
          >
            <div className="flex flex-col gap-4">
              <Tabs
                label={intl.formatMessage({ id: 'stats.tabs' })}
                value={tab}
                onValueChange={(next) => {
                  go({ aba: next })
                }}
                items={items}
              >
                <div className="pt-4">{filtersBar(true)}</div>
                <div ref={headingEnd} aria-hidden="true" />
                <Held pending={drawing}>
                  {empty ? (
                    <div className="pt-4">
                      <EmptyState
                        title={intl.formatMessage({ id: emptyTitle })}
                        action={
                          <Button
                            variant="secondary"
                            onClick={() => {
                              go({ periodo: { kind: 'all' }, sources: allSources })
                            }}
                          >
                            {intl.formatMessage({ id: 'stats.period.seeAll' })}
                          </Button>
                        }
                      />
                    </div>
                  ) : (
                    <>
                      <TabPanel value="geral" className="flex flex-col gap-6">
                        <SourcesSplit stats={stats} options={options} />
                        <Overview
                          stats={stats}
                          players={players}
                          range={range}
                          periodLabel={periodLabel}
                          onOpenRanking={(id) => {
                            setOpened({ kind: 'metric', id })
                          }}
                          onOpenTable={() => {
                            go({ aba: 'tabela' })
                          }}
                        />
                      </TabPanel>
                      <TabPanel value="voce" className="@container flex flex-col gap-4">
                        <You
                          view={ver ?? 'resumo'}
                          onViewChange={(next) => {
                            go({ ver: next })
                          }}
                          input={input}
                          row={stats.players.get(viewer.playerId)}
                        >
                          {(recent) => (
                            <Personal
                              stats={stats}
                              allTime={allTime}
                              players={players}
                              playerId={viewer.playerId}
                              minGames={minGames}
                              boards={boards}
                              origin={originOf('voce')}
                              range={range}
                              recent={recent}
                              onOpenRanking={setOpened}
                            />
                          )}
                        </You>
                      </TabPanel>
                      <TabPanel value="duelo" className="@container flex flex-col gap-4">
                        <Suspense fallback={<div className="min-h-dvh" />}>
                          <DuelTab
                            groupId={groupId}
                            insights={insights}
                            stats={stats}
                            players={players}
                            minGames={minGames}
                            a={a ?? viewer.playerId}
                            b={b}
                            onChange={(duel) => {
                              go({ duel })
                            }}
                            origin={duelOrigin}
                            skills={standing === 'outsider' ? undefined : contenders}
                            focus={foco ?? defaultFocus}
                            onFocusChange={(focus) => {
                              go({ focus })
                            }}
                          />
                        </Suspense>
                      </TabPanel>
                      {/* Cards count columns by the room they get, which a ranking open beside them halves. */}
                      <TabPanel value="destaques" className="@container flex flex-col gap-4">
                        <Highlights
                          boards={boards}
                          players={players}
                          onOpenRanking={setOpened}
                          origin={originOf('destaques')}
                        >
                          {teamShape === undefined ? null : (
                            <BestTeam
                              stats={listed}
                              players={players}
                              shape={teamShape}
                              onShapeChange={(team) => {
                                go({ team })
                              }}
                              minGames={minGames}
                              origin={originOf('destaques')}
                              onOpenRanking={() => {
                                setOpened({ kind: 'highlight', id: teamBoardId })
                              }}
                            />
                          )}
                        </Highlights>
                        <Historic stats={stats} players={players} origin={originOf('destaques')} />
                      </TabPanel>
                      <TabPanel value="rankings" className="@container flex flex-col gap-4">
                        {standing === 'outsider' ? null : <OverallLink groupId={groupId} />}
                        <Leaderboards
                          stats={listed}
                          players={players}
                          viewerId={viewer.playerId}
                          minGames={minGames}
                          onOpenRanking={setOpened}
                        />
                      </TabPanel>
                      <TabPanel value="tabela" className="flex flex-col gap-4">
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
                </Held>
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
            mine={opened?.kind === 'highlight' && opened.mine === true}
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
        {side?.kind === 'view' ? (
          <Fragment key={side.key}>
            {side.render(() => {
              setSide(undefined)
            })}
          </Fragment>
        ) : null}
      </div>
    </PeekProvider>
  )
}

/**
 * The group's general ranking, by everyone's overall: a page of its own, not
 * one more ranking of the period, so it says what makes it different.
 */
function OverallLink({ groupId }: { groupId: GroupId }) {
  return (
    <Link
      to="/app/grupo/$groupId/ranking"
      params={{ groupId }}
      data-testid="stats-overall-ranking"
      className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-2 hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action @3xl:self-start"
    >
      <ListOrdered aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          <FormattedMessage id="stats.overall.link" />
        </span>
        <span className="block text-sm text-text-muted">
          <FormattedMessage id="stats.overall.hint" />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
    </Link>
  )
}

/** A team in the search: only what differs from the group's usual team and its usual formation. */
function searchOfShape(
  shape: TeamShape,
  usualSize: TeamSize,
): { jogadores?: TeamSize; formacao?: string } {
  const usual = shapeOf(shape.size, undefined)
  const formation = formationText(shape.formation)
  return {
    ...(shape.size === usualSize ? {} : { jogadores: shape.size }),
    ...(formation === formationText(usual.formation) ? {} : { formacao: formation }),
  }
}

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

function firstDayOf(instant: string | undefined): Date | undefined {
  return instant === undefined ? undefined : new Date(instant)
}
