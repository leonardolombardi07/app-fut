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
  type PlayerId,
  type TeamSize,
} from '@repo/domain'
import {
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
import { Bar, Block, Loading } from '@/components/ui/skeleton'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { usePlayers, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Held } from '@/lib/held'
import { onDemand } from '@/lib/on-demand'
import { dot, space, unknownValue, versus } from '@/lib/punctuation'
import { absoluteUrl } from '@/lib/share'
import { PlayerAvatar } from '../player-avatar'
import { scrollPageTo } from '../page-scroll'
import { PlayerPanel, opened as nextOpen, type OpenPlayer } from '../player-panel'
import { RetrospectiveLink } from '../retrospective-link'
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
import { Overview, type DayRange } from '../stats/overview'
import { Personal } from '../stats/personal'
import { RankingPanel, type OpenRanking } from '../stats/ranking-panel'
import { useRankings } from '../stats/rankings'
import { type Sample } from '../stats/sample'
import { StatsFilters, type PeriodFacet, type SourcesFacet } from '../stats/stats-filters'
import { StatsTable } from '../stats/stats-table/stats-table'
import { useBoards, useMetricBoard } from '../stats/use-boards'
import { You, type YouDays } from '../stats/you'
import { YouPicker, youSubject, youSubjectParam } from '../stats/you-picker'
import { type YouView, youViewParam } from '../stats/you-view'
import { SideLoading } from '../side-view'
import { PlayersFrame } from './frame'
import { type PlayersExtras, type PlayersPlace, type PlayersRouting } from './scope'
import { listViewOf, type PlayersAddress, type PlayersTab, type View } from './search'
import { TabHeader, useScrolledPast } from './tab-header'
import { tabOf } from './tab-items'
import { RankingsSwitch, useView } from './views'

const duel = onDemand(() => import('./duel-tab').then((module) => module.DuelTab))
const preloadDuel = duel.preload

const DuelTab = duel.Component

/**
 * Voce and the duel are about chosen players, and Coletivo about everyone:
 * they read the default minimum of games.
 */
const ranks: ReadonlySet<PlayersTab> = new Set(['destaques', 'rankings'])

export function viewOf(aba: PlayersTab | undefined, vista: View | undefined): View | undefined {
  return aba === 'tabela' ? 'tabela' : vista
}

export type NumbersData = {
  stats: GroupStats
  /** Where one player's games on the Voce tab come from, counted as `stats` was. */
  days: YouDays
  /** The whole history whatever the period, for a running total: the group's only. */
  allTime?: Pick<GroupStats, 'players'> | undefined
  /** One pelada has none worth one. */
  range: DayRange | undefined
  /** One pelada: the tabs that rank count the day's matches instead of peladas. */
  oneDay: boolean
}

/** A pelada's or a championship's scope has none. */
export type GroupFilters = {
  period: PeriodFacet
  sources: SourcesFacet
  onClear: (games: GamesFilter | undefined) => void
  /** So a shared card's link opens what was shared. */
  query: Record<string, string>
}

/** One at a time, so they never stack. */
type Side =
  | { kind: 'ranking'; ranking: OpenRanking }
  | { kind: 'player'; open: OpenPlayer }
  | { kind: 'view'; key: string; render: SideRender }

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
  extras = {},
}: {
  place: PlayersPlace
  routing: PlayersRouting
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
  data: NumbersData
  /** What the numbers cover: the period, the pelada, the championship. */
  label: string
  filters?: GroupFilters | undefined
  pending?: boolean
  /** Nothing was ever played: said in place of every tab, with no filter to change. */
  blank?: ReactNode
  /** Nothing in what the filters picked: said under them. */
  empty?: ReactNode
  overviewLead?: ReactNode
  /** Without it the best team's card is left out. */
  teamSize: TeamSize | undefined
  extras?: PlayersExtras
}) {
  const intl = useIntl()
  const { search, onSearch } = routing
  /* The tabs and filters answer a press at once from `search`; `drawn` is computed in the background. */
  const drawn = useDeferredValue(search)
  const drawing = drawn !== search || pending
  const { aba, ver, jogador, jogos, ordem, a, b, foco, jogadores, formacao } = search
  const { stats, days, oneDay, range } = data
  const member = place.member
  const container = useRef<HTMLDivElement>(null)
  const askedView = viewOf(aba, search.vista)
  /* The leaders' boards only when asked for; else the width picks the list or the table. */
  const listView = useView(listViewOf(askedView), container)
  const view: View | undefined = askedView === 'lideres' ? 'lideres' : listView
  const viewer = useViewer()
  const players = usePlayers(place.subjects)
  const format = useFormat()
  const headingEnd = useRef<HTMLDivElement>(null)
  const condense = useScrolledPast(headingEnd)
  const [side, setSide] = useState<Side>()
  const outerPeek = usePeek()
  const openSide = useOpenSide()
  const closeSide = useCloseSide()
  const [chosenDayGames, setDayGames] = useState<DayGamesFilter>(everyDayGame)
  /* So the duel tab opens at once, without competing with the screen's first draw. */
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
  /* Kept here, so a player opened from the full-screen table opens over it. */
  const [tableFull, setTableFull] = useState(false)
  const opened = side?.kind === 'ranking' ? side.ranking : undefined
  const openPlayer = side?.kind === 'player' ? side.open : undefined
  /* Someone from outside the group opens a player where the shell does. */
  function peek(playerId: PlayerId, options: PeekOptions = {}): void {
    if (member !== undefined) {
      own()
      setSide({ kind: 'player', open: nextOpen(openPlayer, playerId) })
      return
    }
    setSide(undefined)
    outerPeek?.(playerId, { ...options, full: tableFull || options.full === true })
  }
  /* Inside a hub the shell may show something beside the screen: this column replaces it. */
  function own(): void {
    if (place.scope !== 'group') closeSide?.()
  }
  function setOpened(ranking: OpenRanking | undefined): void {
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

  const ranking = ranks.has(tab)
  const gamesFilter = useMemo(() => (ranking ? gamesOf(jogos) : automaticGames), [ranking, jogos])
  const drawnTab = tabOf(drawn.aba)
  const drawnRanking = ranks.has(drawnTab)
  const drawnGames = useMemo(
    () => (drawnRanking ? gamesOf(drawn.jogos) : automaticGames),
    [drawnRanking, drawn.jogos],
  )
  /* Off the tabs that rank there is no cap, so Voce never loses its own player. */
  const dayGames = drawnRanking ? chosenDayGames : everyDayGame
  const needed = useMemo(() => gamesRange(drawnGames, stats), [drawnGames, stats])
  /* On one pelada who has played enough is said in the day's matches. */
  const minGames = needed.min
  const sample: Sample | undefined = oneDay
    ? { unit: 'matches', count: dayGames.min ?? 1 }
    : undefined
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
  const boards = useBoards(listed, players, minGames, capNote, sample, place.scope)
  /*
   * Every statistic's ranking, worked out once per scope, period and minimum
   * and read by the leaders, an opened ranking and Voce's places alike.
   */
  const rankings = useRankings(listed, players, minGames)
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    rankings,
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
    /* A player opened from the rankings' list or table belongs to it. */
    if (nextTab !== 'rankings' || (nextView ?? view) === 'lideres') {
      setTableFull(false)
      if (side?.kind === 'player') setSide(undefined)
    }
    const sides = next.duel ?? { a, b }
    const team = next.team ?? teamShape
    /* The usual team leaves the address clean. */
    const custom =
      nextTab === 'destaques' && team !== undefined && teamSize !== undefined
        ? searchOfShape(team, teamSize)
        : {}
    const address: Partial<PlayersAddress> = {
      aba: nextTab === 'elenco' ? undefined : nextTab,
      vista: nextView,
      ver: nextTab === 'voce' ? youViewParam(next.ver ?? ver ?? 'resumo') : undefined,
      jogador:
        nextTab === 'voce'
          ? youSubjectParam(next.jogador ?? jogador ?? viewer.playerId, viewer.playerId)
          : undefined,
      jogos: next.games === undefined ? jogos : gamesParamOf(next.games),
      ordem: next.ordem ?? (nextTab === 'rankings' ? ordem : undefined),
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

  /* With the cap, so a shared card does not pass for the whole. */
  const listsLabel = dayGamesOn
    ? `${label}${dot}${dayGamesLabel(intl, dayGames)}`
    : cap === undefined || oneDay
      ? label
      : `${label}${dot}${intl.formatMessage({ id: 'stats.games.capLabel' }, { count: cap })}`

  function originOf(from: PlayersTab, more: Record<string, string> = {}): CardOrigin {
    const query = new URLSearchParams({
      aba: from,
      ...(filters?.query ?? {}),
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

  function filtersBar(summary: boolean | 'wide'): ReactNode {
    if (oneDay) {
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

  if (blank !== undefined) {
    return (
      <PlayersFrame place={place} containerRef={container}>
        {tabsOf(
          <div className="flex flex-col gap-4 pt-4">
            {blank}
            {/* A championship's rule of cards does not wait for a game. */}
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
        scrollPageTo({ top: 0 })
      }}
      kicker={condensedKicker}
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
  const bar = filtersBar(true)

  const sidePanels = (
    <>
      {openPlayer === undefined || member === undefined ? null : (
        <PlayerPanel
          key={openPlayer.playerId}
          groupId={member.groupId}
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
          subjects={place.subjects}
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
                  go({ aba: 'rankings', vista: 'tabela', ordem: id })
                },
              }
            : {})}
        />
      )}
      {side?.kind === 'view' ? (
        /* A view that reads what names it, or whose code is on its way, still opens at once. */
        <Suspense
          key={side.key}
          fallback={
            <SideLoading
              onClose={() => {
                setSide(undefined)
              }}
            />
          }
        >
          {side.render(() => {
            setSide(undefined)
          })}
        </Suspense>
      ) : null}
    </>
  )

  const switcher = (
    <RankingsSwitch
      value={view}
      onValueChange={(next) => {
        go({ vista: next })
      }}
    />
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
        go({ aba: 'rankings', vista: 'tabela' })
      }}
    />
  )

  const panels = (
    <>
      <TabPanel value="geral" className="flex flex-col gap-6">
        {overviewLead}
        {overview}
      </TabPanel>
      <TabPanel value="voce" className="@container flex flex-col gap-4">
        <You
          view={ver ?? 'resumo'}
          onViewChange={(next) => {
            go({ ver: next })
          }}
          days={days}
          row={stats.players.get(subject)}
          picker={
            <>
              <YouPicker
                stats={stats}
                players={players}
                viewerId={viewer.playerId}
                value={subject}
                onValueChange={(next) => {
                  go({ jogador: next })
                }}
              />
              {/* The group's year only: a pelada or a championship has none of its own. */}
              {place.scope !== 'group' ||
              member === undefined ||
              !stats.players.has(subject) ? null : (
                <RetrospectiveLink
                  groupId={member.groupId}
                  playerId={subject}
                  year={
                    days.kind === 'served' && days.period.kind === 'year'
                      ? days.period.year
                      : undefined
                  }
                />
              )}
            </>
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
              rankings={rankings}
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
        <Suspense fallback={<DuelSkeleton />}>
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
        {/* A championship's scorers and rule of cards are its own, whatever the view. */}
        {extras.rankingsLead}
        {nobodyInDay || view === 'lideres' ? (
          <>
            {switcher}
            {nobodyInDay ? (
              <DayEmpty />
            ) : (
              <Leaderboards
                stats={listed}
                rankings={rankings}
                players={players}
                viewerId={viewer.playerId}
                minGames={minGames}
                {...(sample === undefined ? {} : { sample })}
                onOpenRanking={setOpened}
              />
            )}
          </>
        ) : view === undefined ? null : (
          /* Unknown only before the first layout effect, which is never painted (`useView`). */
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
            view={view}
            lead={
              <RankingsSwitch
                compact
                value={view}
                onValueChange={(next) => {
                  go({ vista: next })
                }}
              />
            }
          />
        )}
        {extras.rankingsTail}
      </TabPanel>
    </>
  )

  const body = (
    <PlayersFrame place={place} containerRef={container} condensed={condensed} side={sidePanels}>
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

/** Everyone left out by the day's filter: said so, not that nothing was played. */
function DayEmpty() {
  const intl = useIntl()
  return (
    <EmptyState
      title={intl.formatMessage({ id: 'stats.dayGames.empty' })}
      description={intl.formatMessage({ id: 'stats.dayGames.empty.hint' })}
    />
  )
}

/** Only what differs from the usual team and its usual formation. */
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

/** The duel before its code: the two sides, then their numbers row by row. */
function DuelSkeleton() {
  return (
    <Loading className="flex min-h-dvh flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 @3xl:gap-8">
        <Block className="h-40" />
        <Block className="h-40" />
      </div>
      {Array.from({ length: 6 }, (_, index) => (
        <Bar key={index} className="h-8" />
      ))}
    </Loading>
  )
}
