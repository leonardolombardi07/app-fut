import {
  capPlayers,
  displayName,
  everyDayGame,
  formationText,
  gamesRange,
  playersByGames,
  pointsRate,
  type DayGamesFilter,
  type GamesFilter,
  type GroupStats,
  type GroupStatsInput,
  type PlayerId,
  type TeamSize,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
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
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { usePlayers, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Held } from '@/lib/held'
import { onDemand } from '@/lib/on-demand'
import { dot, space, unknownValue, versus } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { PlayerAvatar } from '../player-avatar'
import { PlayerPanel, opened as nextOpen, type OpenPlayer } from '../player-panel'
import {
  PeekProvider,
  useCloseSide,
  useOpenSide,
  usePeek,
  type PeekOptions,
  type SideRender,
} from '../player-peek'
import { type CompareFocus, defaultFocus, focusParam } from '../compare/focus'
import { BestTeam, shapeOf, teamBoardId, useTeamBoard, type TeamShape } from '../stats/best-team'
import { DayGamesControl, dayGamesLabel } from '../stats/day-games-control'
import { automaticGames, gamesOf, gamesParamOf } from '../stats/games-filter'
import { type CardOrigin } from '../stats/highlight-card'
import { Highlights } from '../stats/highlights'
import { Historic } from '../stats/historic'
import { Leaderboards } from '../stats/leaderboards'
import { type MetricId } from '../stats/metric-ids'
import { OverallLink } from '../stats/overall-link'
import { Overview, type DayRange } from '../stats/overview'
import { Personal } from '../stats/personal'
import { RankingPanel, type OpenRanking } from '../stats/ranking-panel'
import { type Sample } from '../stats/sample'
import { StatsFilters, type PeriodFacet, type SourcesFacet } from '../stats/stats-filters'
import { StatsTable } from '../stats/stats-table/stats-table'
import { useBoards, useMetricBoard } from '../stats/use-boards'
import { You } from '../stats/you'
import { YouPicker, youSubject, youSubjectParam } from '../stats/you-picker'
import { type YouView, youViewParam } from '../stats/you-view'
import { inlineActions, PlayersFrame } from './frame'
import { type PlayersExtras, type PlayersPlace, type PlayersRouting } from './scope'
import { type PlayersAddress, type PlayersTab, type View } from './search'
import { TabHeader, useScrolledPast } from './tab-header'
import { tabOf } from './tab-items'
import { PhoneViewButton, statsViews, useView, ViewSwitch } from './views'

const duel = onDemand(() => import('./duel-tab').then((module) => module.DuelTab))
const preloadDuel = duel.preload

/** Mano a mano, its radar and its ties load with the tab, not with the screen. */
const DuelTab = duel.Component

/**
 * The tabs that rank everybody, where who has played enough is a choice.
 * Você and the duel are about chosen players: they read the default minimum.
 */
const ranks: ReadonlySet<PlayersTab> = new Set(['destaques', 'rankings'])

/** The view an address asks for, an old link to the numbers' table included. */
export function viewOf(aba: PlayersTab | undefined, vista: View | undefined): View | undefined {
  return aba === 'tabela' ? 'tabela' : vista
}

/** The numbers of the scope, and what they were computed from. */
export type NumbersData = {
  stats: GroupStats
  /** What `stats` was computed from, for one player's games on the Você tab. */
  input: GroupStatsInput
  /** The whole history whatever the period, for a running total: the group's only. */
  allTime?: Pick<GroupStats, 'players'> | undefined
  /** The days the numbers span, for the calendar and the bars; one pelada has none worth one. */
  range: DayRange | undefined
  /**
   * One pelada: everyone played the one day, so the tabs that rank count the
   * day's matches instead of peladas, and the records are the day's own.
   */
  oneDay: boolean
}

/** The group's own filters: which period, which peladas and championships. A scope has none. */
export type GroupFilters = {
  period: PeriodFacet
  sources: SourcesFacet
  /** Back to the defaults, with who has played enough when the tab ranks. */
  onClear: (games: GamesFilter | undefined) => void
  /** The filters in the address, so a shared card's link opens what was shared. */
  query: Record<string, string>
}

/** What is open beside the screen: one at a time, so they never stack. */
type Side =
  | { kind: 'ranking'; ranking: OpenRanking }
  | { kind: 'player'; open: OpenPlayer }
  /* What a number opens: the days behind it, a day. */
  | { kind: 'view'; key: string; render: SideRender }

/**
 * The numbers of Jogadores (Números, Você, Duelo, Destaques, Rankings), the
 * same tabs in the group, a pelada and a championship (C16.19), and beside
 * them on a wide window the ranking someone opened or the player pressed in
 * the table: a column they can widen, or open to the whole screen, while the
 * cards or the table stay in view. On a phone it opens over them.
 */
export function Numbers({
  place,
  routing,
  tab,
  items,
  data,
  label,
  filters,
  pending = false,
  blank,
  empty,
  overviewLead,
  teamSize,
  overallHint,
  extras = {},
}: {
  place: PlayersPlace
  routing: PlayersRouting
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
  data: NumbersData
  /** What the numbers cover, as a shared card and the condensed header say it: the period, the pelada, the championship. */
  label: string
  filters?: GroupFilters | undefined
  /** The group's filters asked for and still being drawn. */
  pending?: boolean
  /** Nothing was ever played: said in place of every tab, with no filter to change. */
  blank?: ReactNode
  /** Nothing in what the filters picked: said under them. */
  empty?: ReactNode
  /** Over the overview: the group's split between peladas and championships. */
  overviewLead?: ReactNode
  /** For the best team; without it the card is left out. */
  teamSize: TeamSize | undefined
  /** Over the rankings, for the group's people: the way to the overall of everyone, and what it says. */
  overallHint?: MessageKey | undefined
  extras?: PlayersExtras
}) {
  const intl = useIntl()
  const { search, onSearch } = routing
  /*
   * The tabs and filters answer a press at once from `search`; what they lead
   * to is computed and drawn from `drawn`, in the background, while the view
   * before stays on screen (see `Tabs`). Input never waits for a table.
   */
  const drawn = useDeferredValue(search)
  const drawing = drawn !== search || pending
  const { aba, ver, jogador, jogos, ordem, a, b, foco, jogadores, formacao } = search
  const { stats, input, oneDay, range } = data
  const member = place.member
  const container = useRef<HTMLDivElement>(null)
  const askedView = viewOf(aba, search.vista)
  const view = useView(askedView, container)
  const viewer = useViewer()
  const players = usePlayers()
  const format = useFormat()
  /* Just under the tabs and filters: once it is gone, the header tells the tab instead. */
  const headingEnd = useRef<HTMLDivElement>(null)
  const condense = useScrolledPast(headingEnd)
  const [side, setSide] = useState<Side>()
  const outerPeek = usePeek()
  const openSide = useOpenSide()
  const closeSide = useCloseSide()
  const [chosenDayGames, setDayGames] = useState<DayGamesFilter>(everyDayGame)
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
  /*
   * The group's people open a player in this screen's column, with the
   * group's panel; someone from outside opens them where the shell does.
   */
  function peek(playerId: PlayerId, options: PeekOptions = {}): void {
    if (member !== undefined) {
      own()
      setSide({ kind: 'player', open: nextOpen(openPlayer, playerId) })
      return
    }
    setSide(undefined)
    outerPeek?.(playerId, { ...options, full: tableFull || options.full === true })
  }
  /*
   * Inside a hub the shell may show a player or a view beside the screen:
   * what opens in this screen's column replaces it, so the two never stack.
   */
  function own(): void {
    if (place.scope !== 'group') closeSide?.()
  }
  function setOpened(ranking: OpenRanking | undefined): void {
    /* The ranking takes this screen's column: whatever the shell shows beside it goes. */
    if (ranking !== undefined) own()
    setSide(ranking === undefined ? undefined : { kind: 'ranking', ranking })
  }
  function openView(key: string, render: SideRender): void {
    if (member === undefined && openSide !== undefined) {
      setSide(undefined)
      openSide(key, render)
      return
    }
    own()
    setSide({ kind: 'view', key, render })
  }

  /* Whose numbers Você shows: the viewer's, else whoever was picked there. */
  const subject = youSubject(stats, viewer.playerId, jogador)
  const subjectPlayer = players.get(subject)
  const focus =
    tab === 'voce' && subject !== viewer.playerId && subjectPlayer !== undefined
      ? { id: subject, name: displayName(subjectPlayer) }
      : undefined

  const teamShape = useMemo(
    () => (teamSize === undefined ? undefined : shapeOf(jogadores ?? teamSize, formacao)),
    [jogadores, formacao, teamSize],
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
  /* Off the tabs that rank there is no cap, so "Você" never loses its own player. */
  const dayGames = drawnRanking ? chosenDayGames : everyDayGame
  const needed = useMemo(() => gamesRange(drawnGames, stats), [drawnGames, stats])
  /*
   * Who has played enough is counted in days, as everywhere; on one pelada it
   * is said in the day's matches: the one asked for, else any.
   */
  const minGames = needed.min
  const sample: Sample | undefined = oneDay
    ? { unit: 'matches', count: dayGames.min ?? 1 }
    : undefined
  /* The lists' statistics: without whoever the maximum leaves out. */
  const listed = useMemo(
    () => (oneDay ? playersByGames(stats, dayGames) : capPlayers(stats, needed.max)),
    [oneDay, stats, dayGames, needed.max],
  )
  const cap = oneDay ? dayGames.max : needed.max
  const capNote =
    cap === undefined
      ? undefined
      : intl.formatMessage(
          { id: oneDay ? 'stats.dayGames.capNote' : 'stats.games.capNote' },
          { count: cap },
        )
  const boards = useBoards(listed, players, minGames, capNote, sample)
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    listed,
    players,
    minGames,
    capNote,
    sample,
  )
  const teamOpen = opened?.kind === 'highlight' && opened.id === teamBoardId
  const teamBoard = useTeamBoard(listed, players, minGames, teamOpen, sample)
  const openBoard =
    opened?.kind === 'highlight'
      ? teamOpen
        ? teamBoard
        : boards.find((board) => board.id === opened.id)
      : metricBoard
  const dayGamesOn = oneDay && (dayGames.min !== undefined || dayGames.max !== undefined)
  /* Everyone left out by the day's filter: say so, rather than that nothing was played. */
  const nobodyInDay = dayGamesOn && listed.players.size === 0

  function go(next: {
    aba?: PlayersTab
    vista?: View
    ver?: YouView
    jogador?: PlayerId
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
      nextTab === 'destaques' && team !== undefined && teamSize !== undefined
        ? searchOfShape(team, teamSize)
        : {}
    const address: Partial<PlayersAddress> = {
      aba: nextTab === 'elenco' ? undefined : nextTab,
      /* The person's choice of list or table stays with them from tab to tab. */
      vista: nextView,
      /* Você's view stays through a change of filter, and goes with the tab. */
      ver: nextTab === 'voce' ? youViewParam(next.ver ?? ver ?? 'resumo') : undefined,
      /* Whoever Você was showing stays through a change of period, while they have numbers in it. */
      jogador:
        nextTab === 'voce'
          ? youSubjectParam(next.jogador ?? jogador ?? viewer.playerId, viewer.playerId)
          : undefined,
      jogos: next.games === undefined ? jogos : gamesParamOf(next.games),
      ordem: next.ordem ?? (nextTab === 'geral' ? ordem : undefined),
      a: nextTab === 'duelo' ? sides.a : undefined,
      b: nextTab === 'duelo' ? sides.b : undefined,
      foco: nextTab === 'duelo' ? focusParam(next.focus ?? foco ?? defaultFocus) : undefined,
      jogadores: undefined,
      formacao: undefined,
      nivel: undefined,
      modo: undefined,
      ...custom,
    }
    onSearch(address)
  }

  /* What a list read with a cap says about itself, so a shared card does not pass for the whole. */
  const listsLabel = dayGamesOn
    ? `${label}${dot}${dayGamesLabel(intl, dayGames)}`
    : cap === undefined || oneDay
      ? label
      : `${label}${dot}${intl.formatMessage({ id: 'stats.games.capLabel' }, { count: cap })}`

  /** Where a shared card leads: this screen, on the tab it came from and what it covered. */
  function originOf(from: PlayersTab, more: Record<string, string> = {}): CardOrigin {
    const query = new URLSearchParams({
      aba: from,
      ...(filters?.query ?? {}),
      /* Only the tabs that rank read it. */
      ...(jogos === undefined || !ranks.has(from) ? {} : { jogos }),
      ...(from === 'destaques' && jogadores !== undefined ? { jogadores: String(jogadores) } : {}),
      ...(from === 'destaques' && formacao !== undefined ? { formacao } : {}),
      ...more,
    })
    return {
      groupName: place.ownerName,
      periodLabel: from === 'voce' || from === 'duelo' ? label : listsLabel,
      url: absoluteUrl(`${place.path}?${query.toString()}`),
    }
  }

  /* Who counts, and in the group which period and which sources: one bar over every tab. */
  function filtersBar(summary: boolean | 'wide'): ReactNode {
    if (oneDay) {
      /* One pelada counts the day's matches, with the same labelled "?" beside it. */
      return ranking ? (
        <DayGamesControl stats={stats} filter={chosenDayGames} onChange={setDayGames} />
      ) : null
    }
    if (filters === undefined && !ranking) return null
    return (
      <StatsFilters
        summary={summary}
        {...(filters === undefined ? {} : { period: filters.period, sources: filters.sources })}
        {...(ranking
          ? {
              games: {
                stats,
                filter: gamesFilter,
                range: needed,
                onChange: (next: GamesFilter) => {
                  go({ games: next })
                },
              },
            }
          : {})}
        onClear={() => {
          if (filters !== undefined) filters.onClear(ranking ? automaticGames : undefined)
          else go({ games: automaticGames })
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
          kicker: `${tabLabel}${dot}${label}`,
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
          kicker: `${tabLabel}${dot}${label}`,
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
        return { kicker: ranking ? listsLabel : label, title: tabLabel }
    }
  }

  function tabsOf(content: ReactNode): ReactNode {
    return (
      <Tabs
        label={intl.formatMessage({ id: 'roster.tabs' })}
        value={tab}
        onValueChange={(next) => {
          go({ aba: next })
        }}
        items={items}
      >
        {content}
      </Tabs>
    )
  }

  /* Nothing played yet: the numbers say so, and the roster is a tab away. */
  if (blank !== undefined) {
    return (
      <PlayersFrame place={place} containerRef={container}>
        {tabsOf(
          <div className="flex flex-col gap-4 pt-4">
            {blank}
            {/* What a scope adds to its rankings does not wait for a game: a championship's rule of cards. */}
            {tab === 'rankings' ? (
              <>
                {extras.rankingsLead}
                {extras.rankingsTail}
              </>
            ) : null}
          </div>,
        )}
      </PlayersFrame>
    )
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
  const inline = inlineActions(place)
  const phoneView = (
    <PhoneViewButton
      names={statsViews}
      value={view}
      onValueChange={(next) => {
        go({ vista: next })
      }}
      testId="stats-view-phone"
    />
  )
  const bar = filtersBar(true)

  const sidePanels = (
    <>
      {openPlayer === undefined || member === undefined ? null : (
        <PlayerPanel
          key={openPlayer.playerId}
          groupId={member.groupId}
          insights={member.insights}
          playerId={openPlayer.playerId}
          view={openPlayer.view}
          onViewChange={(next) => {
            setSide({ kind: 'player', open: { playerId: openPlayer.playerId, view: next } })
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
    </>
  )

  const overview = (
    <Overview
      stats={stats}
      players={players}
      range={range}
      oneDay={oneDay}
      periodLabel={label}
      onOpenRanking={(id) => {
        setOpened({ kind: 'metric', id })
      }}
      onOpenTable={() => {
        go({ vista: 'tabela' })
      }}
    />
  )

  const panels = (
    <>
      <TabPanel value="geral" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <ViewSwitch
            names={statsViews}
            value={view}
            onValueChange={(next) => {
              go({ vista: next })
            }}
            testId="stats-view"
          />
          {/* Inside a hub the header has no room: the phone's switch is the tab's first tool. */}
          {inline ? <div className="ml-auto">{phoneView}</div> : null}
        </div>
        {/* Before the screen measured itself both are drawn, and its width shows one. */}
        {view === 'tabela' ? null : (
          <div className={cn('flex flex-col gap-6', view === undefined && '@3xl/views:hidden')}>
            {overviewLead}
            {overview}
          </div>
        )}
        {view === 'lista' ? null : (
          <div
            className={cn('flex flex-col gap-4', view === undefined && 'hidden @3xl/views:flex')}
          >
            {nobodyInDay ? (
              <DayEmpty />
            ) : (
              <StatsTable
                key={ordem ?? 'goals'}
                stats={listed.players}
                players={players}
                memberships={place.memberships}
                minGames={minGames}
                {...(sample === undefined ? {} : { sample })}
                initialSort={ordem ?? 'goals'}
                onOpenPlayer={(playerId) => {
                  peek(playerId, { tab: 'estatisticas' })
                }}
                openId={openPlayer?.playerId}
                fullscreen={tableFull}
                onFullscreenChange={setTableFull}
              />
            )}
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
              allTime={data.allTime}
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
            member={member}
            stats={stats}
            players={players}
            minGames={minGames}
            a={a ?? viewer.playerId}
            b={b}
            onChange={(next) => {
              go({ duel: next })
            }}
            origin={duelOrigin}
            focus={foco ?? defaultFocus}
            onFocusChange={(next) => {
              go({ focus: next })
            }}
          />
        </Suspense>
      </TabPanel>
      {/* Cards count columns by the room they get, which a ranking open beside them halves. */}
      <TabPanel value="destaques" className="@container flex flex-col gap-4">
        {nobodyInDay ? (
          <DayEmpty />
        ) : (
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
                {...(sample === undefined ? {} : { sample })}
                origin={originOf('destaques')}
                onOpenRanking={() => {
                  setOpened({ kind: 'highlight', id: teamBoardId })
                }}
              />
            )}
          </Highlights>
        )}
        <Historic stats={stats} players={players} origin={originOf('destaques')} />
      </TabPanel>
      <TabPanel value="rankings" className="@container flex flex-col gap-4">
        {member === undefined || overallHint === undefined ? null : (
          <OverallLink groupId={member.groupId} hintId={overallHint} />
        )}
        {extras.rankingsLead}
        {nobodyInDay ? (
          <DayEmpty />
        ) : (
          <Leaderboards
            stats={listed}
            players={players}
            viewerId={viewer.playerId}
            minGames={minGames}
            {...(sample === undefined ? {} : { sample })}
            onOpenRanking={setOpened}
          />
        )}
        {extras.rankingsTail}
      </TabPanel>
    </>
  )

  /* A player opened from any tab takes this page's column, in place of a ranking. */
  const body = (
    <PlayersFrame
      place={place}
      containerRef={container}
      {...(inline || tab !== 'geral' ? {} : { actions: phoneView })}
      condensed={condensed}
      side={sidePanels}
    >
      <div className="flex flex-col gap-4">
        {tabsOf(
          <>
            {bar === null ? null : <div className="pt-4">{bar}</div>}
            <div ref={headingEnd} aria-hidden="true" />
            <Held pending={drawing}>
              {empty === undefined ? panels : <div className="pt-4">{empty}</div>}
            </Held>
          </>,
        )}
      </div>
    </PlayersFrame>
  )
  return (
    <PeekProvider peek={peek} side={openView}>
      {body}
    </PeekProvider>
  )
}

/** Everyone left out by the day's filter: said so, rather than that nothing was played. */
function DayEmpty() {
  const intl = useIntl()
  return (
    <EmptyState
      title={intl.formatMessage({ id: 'stats.dayGames.empty' })}
      description={intl.formatMessage({ id: 'stats.dayGames.empty.hint' })}
    />
  )
}

/** A team in the search: only what differs from the usual team and its usual formation. */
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
