import {
  capPlayers,
  displayName,
  pointsRate,
  formationText,
  gamesRange,
  type GamesFilter,
  type GroupId,
  type PlayerId,
  type TeamSize,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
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
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import {
  now,
  useGroup,
  useGroupInsights,
  useGroupPlay,
  useMemberships,
  useNow,
  usePlayers,
  useStanding,
  useViewer,
  type GroupInsights,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Held } from '@/lib/held'
import { dot, space, unknownValue, versus } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { Screen } from '../../../-shared/screen'
import { PlayerPanel, opened as nextOpen, type OpenPlayer } from '../../../-shared/player-panel'
import { PeekProvider, type SideRender } from '../../../-shared/player-peek'
import {
  BestTeam,
  shapeOf,
  teamBoardId,
  useTeamBoard,
  type TeamShape,
} from '../../../-shared/stats/best-team'
import { type CompareFocus, defaultFocus, focusParam } from '../../../-shared/compare/focus'
import { useContenders } from '../../../-shared/compare/use-contenders'
import { automaticGames, gamesOf, gamesParamOf } from '../../../-shared/stats/games-filter'
import { Historic } from '../../../-shared/stats/historic'
import { type CardOrigin } from '../../../-shared/stats/highlight-card'
import { Highlights } from '../../../-shared/stats/highlights'
import { Leaderboards } from '../../../-shared/stats/leaderboards'
import { type MetricId } from '../../../-shared/stats/metric-ids'
import { Overview } from '../../../-shared/stats/overview'
import { OverallLink } from '../../../-shared/stats/overall-link'
import { periodOptions } from '../../../-shared/stats/period-options'
import {
  defaultPeriod,
  periodOf,
  rangeOf,
  samePeriod,
  searchOf,
  type Period,
} from '../../../-shared/stats/period'
import { Personal } from '../../../-shared/stats/personal'
import { RankingPanel, type OpenRanking } from '../../../-shared/stats/ranking-panel'
import { allSources, sourcesOf, sourcesParams, type Sources } from '../../../-shared/stats/scope'
import { SourcesSplit } from '../../../-shared/stats/sources-split'
import { StatsFilters, useSourcesLabel } from '../../../-shared/stats/stats-filters'
import { StatsTable } from '../../../-shared/stats/stats-table/stats-table'
import { useBoards, useMetricBoard } from '../../../-shared/stats/use-boards'
import { useStats } from '../../../-shared/stats/use-stats'
import { pageHead } from '@/lib/head'
import { onDemand } from '@/lib/on-demand'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { Roster } from './-index/roster'
import { PlayersSearch, type PlayersTab, type View } from './-index/search'
import { PhoneViewButton, statsViews, useView, ViewSwitch } from './-index/views'
import { tabItems } from './-index/tab-items'
import { AffinityScreen } from './-index/affinity/screen'
import { TabHeader, useScrolledPast } from './-index/tab-header'
import { You } from '../../../-shared/stats/you'
import { YouPicker, youSubject, youSubjectParam } from '../../../-shared/stats/you-picker'
import { type YouView, youViewParam } from '../../../-shared/stats/you-view'
import { StatsSkeleton } from './-index/stats-skeleton'

type Tab = PlayersTab

/**
 * The tabs that rank everybody, where who has played enough is a choice.
 * Você and the duel are about chosen players: they read the default minimum.
 */
const duel = onDemand(() => import('./-index/duel-tab').then((module) => module.DuelTab))
const preloadDuel = duel.preload

/** Mano a mano, its radar and its ties load with the tab, not with the screen. */
const DuelTab = duel.Component

const ranks: ReadonlySet<Tab> = new Set(['destaques', 'rankings'])

/** The tab an address names: the numbers' old table tab is the numbers' tab now, on its table. */
function tabOf(aba: Tab | undefined): Tab {
  return aba === 'tabela' ? 'geral' : (aba ?? 'elenco')
}

/** The view an address asks for, an old link to the numbers' table included. */
function viewOf(aba: Tab | undefined, vista: View | undefined): View | undefined {
  return aba === 'tabela' ? 'tabela' : vista
}

export const Route = createFileRoute('/app/grupo/$groupId/jogadores/')({
  head: () => pageHead({ title: 'meta.group.roster.title' }),
  validateSearch: PlayersSearch,
  component: PlayersScreen,
})

function PlayersScreen() {
  const { groupId } = Route.useParams()
  const intl = useIntl()
  const group = useGroup(groupId)
  return (
    <Suspense
      fallback={<StatsSkeleton group={group} title={intl.formatMessage({ id: 'roster.title' })} />}
    >
      <Players groupId={groupId} />
    </Suspense>
  )
}

/**
 * The group's people and their numbers, one place with one row of views
 * (architecture.md, "Jogadores"): the attribute table first, then the
 * statistics, then, for organizers, the whole group's affinity. The three are
 * separate components, so the roster never pays for the statistics' computing
 * and a group with no game yet still has its table and its affinity; the row
 * of tabs is the same in all. The view a press asks for is
 * drawn in the background while the one before stays (`useDeferredValue`),
 * as the statistics' own tabs do.
 */
function Players({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const navigate = Route.useNavigate()
  const { aba, vista } = Route.useSearch()
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  /* Computed once here and passed down: the table, the panels and every tab read the same history. */
  const insights = useGroupInsights(groupId)
  const seesTies = can('ties.view')
  /* Affinity is the organizers': anyone else asking for it lands on the table. */
  const asked = tabOf(aba)
  const tab: Tab = asked === 'afinidade' && !seesTies ? 'elenco' : asked
  const drawn = useDeferredValue(tab)
  function onTabChange(next: Tab): void {
    /* The statistics' filters stay in the address, for the way back to them; affinity's go with it. */
    void navigate({
      search: (previous) => ({
        ...previous,
        aba: next === 'elenco' ? undefined : next,
        vista: viewOf(previous.aba, previous.vista),
        ...(next === 'afinidade' ? {} : { nivel: undefined, modo: undefined }),
      }),
      replace: true,
      resetScroll: false,
    })
  }
  if (drawn === 'afinidade') {
    return (
      <AffinityScreen
        groupId={groupId}
        insights={insights}
        editable={can('ties.edit')}
        tab={tab}
        items={tabItems(intl, seesTies)}
        onTabChange={onTabChange}
      />
    )
  }
  if (drawn !== 'elenco') return <Stats groupId={groupId} insights={insights} />
  return (
    <Roster
      groupId={groupId}
      insights={insights}
      tab={tab}
      onTabChange={onTabChange}
      vista={viewOf(aba, vista)}
      onViewChange={(next) => {
        void navigate({
          search: (previous) => ({ ...previous, vista: next }),
          replace: true,
          resetScroll: false,
        })
      }}
    />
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
function Stats({ groupId, insights }: { groupId: GroupId; insights: GroupInsights }) {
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
    jogador,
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
  const tab: Tab = tabOf(aba)
  /* The screen and what opens beside it, so a player or a ranking opened does not switch the view. */
  const container = useRef<HTMLDivElement>(null)
  const askedView = viewOf(aba, search.vista)
  const view = useView(askedView, container)
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const period = useMemo(() => periodOf(periodo, new Date(now())), [periodo])
  const viewer = useViewer()
  /* Just under the tabs and filters: once it is gone, the header tells the tab instead. */
  const headingEnd = useRef<HTMLDivElement>(null)
  const condense = useScrolledPast(headingEnd)
  const format = useFormat()
  const players = usePlayers()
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
  const { standing, can } = useStanding(groupId, viewer.playerId)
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

  /* Whose numbers Você shows: the viewer's, else whoever was picked there. */
  const subject = youSubject(stats, viewer.playerId, jogador)
  const subjectPlayer = players.get(subject)
  const focus =
    tab === 'voce' && subject !== viewer.playerId && subjectPlayer !== undefined
      ? { id: subject, name: displayName(subjectPlayer) }
      : undefined

  /* A group has no team size of its own: its usual court's (C15.8). */
  const usualPlay = useGroupPlay(groupId)
  const usualSize = group === undefined ? undefined : usualPlay.playersPerTeam
  const teamShape = useMemo(
    () => (usualSize === undefined ? undefined : shapeOf(jogadores ?? usualSize, formacao)),
    [jogadores, formacao, usualSize],
  )

  /* The numbers' table ranks; its overview, all cards, does not read who played enough. */
  const ranking = ranks.has(tab) || (tab === 'geral' && view === 'tabela')
  /* Kept in the address for the tabs that rank, and not read by the others. */
  const gamesFilter = useMemo(() => (ranking ? gamesOf(jogos) : automaticGames), [ranking, jogos])
  const drawnTab = tabOf(drawn.aba)
  const drawnRanking =
    ranks.has(drawnTab) ||
    (drawnTab === 'geral' && (viewOf(drawn.aba, drawn.vista) ?? view) === 'tabela')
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
    vista?: View
    ver?: YouView
    jogador?: PlayerId
    periodo?: Period
    sources?: Sources
    games?: GamesFilter
    ordem?: MetricId
    duel?: { a: PlayerId | undefined; b: PlayerId | undefined }
    focus?: CompareFocus
    team?: TeamShape
  }): void {
    const nextTab = next.aba ?? tab
    const nextView = next.vista ?? askedView
    /* A player opened from the table belongs to it. */
    if (nextTab !== 'geral' || (nextView ?? view) === 'lista') {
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
        aba: nextTab === 'elenco' ? undefined : nextTab,
        /* The person's choice of list or table stays with them from tab to tab. */
        vista: nextView,
        /* Você's view stays through a change of period or filter, and goes with the tab. */
        ver: nextTab === 'voce' ? youViewParam(next.ver ?? ver ?? 'resumo') : undefined,
        /* Whoever Você was showing stays through a change of period, while they have numbers in it. */
        jogador:
          nextTab === 'voce'
            ? youSubjectParam(next.jogador ?? jogador ?? viewer.playerId, viewer.playerId)
            : undefined,
        periodo: searchOf(next.periodo ?? period, new Date(now())),
        ...sourcesParams(next.sources ?? sources),
        jogos: next.games === undefined ? jogos : gamesParamOf(next.games),
        ordem: next.ordem ?? (nextTab === 'geral' ? ordem : undefined),
        a: nextTab === 'duelo' ? sides.a : undefined,
        b: nextTab === 'duelo' ? sides.b : undefined,
        foco: nextTab === 'duelo' ? focusParam(next.focus ?? foco ?? defaultFocus) : undefined,
        ...custom,
      },
      replace: true,
      resetScroll: false,
    })
  }

  const items = tabItems(intl, can('ties.view'))

  /* Nothing played yet: the numbers say so, and the roster is a tab away. */
  if (!everPlayed) {
    return (
      <Screen group={group} title={intl.formatMessage({ id: 'roster.title' })}>
        <Tabs
          label={intl.formatMessage({ id: 'roster.tabs' })}
          value={tab}
          onValueChange={(next) => {
            go({ aba: next })
          }}
          items={items}
        >
          <div className="pt-4">
            <EmptyState
              title={intl.formatMessage({ id: 'stats.empty.title' })}
              description={intl.formatMessage({ id: 'stats.empty.hint' })}
            />
          </div>
        </Tabs>
      </Screen>
    )
  }

  const periods = periodOptions(intl, new Date(at), years)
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
      url: absoluteUrl(`/app/grupo/${groupId}/jogadores?${query.toString()}`),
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
        const me = players.get(subject)
        const row = stats.players.get(subject)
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
      /* Only for the moment the roster's or the affinity's tab is pressed and not yet drawn. */
      case 'elenco':
      case 'afinidade':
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
      <div ref={container} className="@container/views lg:flex lg:items-start">
        <div className="min-w-0 flex-1">
          <Screen
            group={group}
            title={intl.formatMessage({ id: 'roster.title' })}
            condensed={condensed}
            {...(tab === 'geral'
              ? {
                  actions: (
                    <PhoneViewButton
                      names={statsViews}
                      value={view}
                      onValueChange={(next) => {
                        go({ vista: next })
                      }}
                      testId="stats-view-phone"
                    />
                  ),
                }
              : {})}
          >
            <div className="flex flex-col gap-4">
              <Tabs
                label={intl.formatMessage({ id: 'roster.tabs' })}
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
                      <TabPanel value="geral" className="flex flex-col gap-4">
                        <ViewSwitch
                          names={statsViews}
                          value={view}
                          onValueChange={(next) => {
                            go({ vista: next })
                          }}
                          testId="stats-view"
                        />
                        {/* Before the screen measured itself both are drawn, and its width shows one. */}
                        {view === 'tabela' ? null : (
                          <div
                            className={cn(
                              'flex flex-col gap-6',
                              view === undefined && '@3xl/views:hidden',
                            )}
                          >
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
                                go({ vista: 'tabela' })
                              }}
                            />
                          </div>
                        )}
                        {view === 'lista' ? null : (
                          <div
                            className={cn(
                              'flex flex-col gap-4',
                              view === undefined && 'hidden @3xl/views:flex',
                            )}
                          >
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
                          </div>
                        )}
                      </TabPanel>
                      <TabPanel value="voce" className="@container flex flex-col gap-4">
                        <You
                          view={ver ?? 'resumo'}
                          onViewChange={(next) => {
                            go({ ver: next })
                          }}
                          input={input}
                          row={stats.players.get(subject)}
                          picker={
                            <YouPicker
                              stats={stats}
                              players={players}
                              viewerId={viewer.playerId}
                              value={subject}
                              onValueChange={(next) => {
                                go({ jogador: next })
                              }}
                            />
                          }
                        >
                          {(recent) => (
                            <Personal
                              stats={stats}
                              allTime={allTime}
                              players={players}
                              playerId={subject}
                              own={subject === viewer.playerId}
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
                        {standing === 'outsider' ? null : (
                          <OverallLink groupId={groupId} hintId="stats.overall.hint" />
                        )}
                        <Leaderboards
                          stats={listed}
                          players={players}
                          viewerId={viewer.playerId}
                          minGames={minGames}
                          onOpenRanking={setOpened}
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
            viewerId={focus?.id ?? viewer.playerId}
            focusName={focus?.name}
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
                    go({ aba: 'geral', vista: 'tabela', ordem: id })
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
