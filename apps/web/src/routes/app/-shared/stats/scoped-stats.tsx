import { LayoutDashboard, Sparkles, Table2, Trophy, UserRound } from 'lucide-react'
import {
  capPlayers,
  displayName,
  everyDayGame,
  gamesRange,
  playersByGames,
  type DayGamesFilter,
  type GamesFilter,
  type GroupStats,
  type GroupStatsInput,
  type Membership,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useMemo, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { type ScopedStatsTab } from './scoped-stats-tab'
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { dot } from '@/lib/punctuation'
import {
  PeekProvider,
  SideProvider,
  useCloseSide,
  useOpenSide,
  usePeek,
  type PeekOptions,
} from '../player-peek'
import { BestTeam, shapeOf, teamBoardId, useTeamBoard, type TeamShape } from './best-team'
import { DayGamesControl, dayGamesLabel } from './day-games-control'
import { automaticGames } from './games-filter'
import { type CardOrigin } from './highlight-card'
import { Highlights } from './highlights'
import { Historic } from './historic'
import { Leaderboards } from './leaderboards'
import { type MetricId } from './metrics'
import { Overview, type DayRange } from './overview'
import { StatsFilters } from './stats-filters'
import { RankingPanel, type OpenRanking } from './ranking-panel'
import { Personal } from './personal'
import { type Sample } from './sample'
import { StatsTable } from './stats-table/stats-table'
import { useBoards, useMetricBoard } from './use-boards'
import { You } from './you'
import { YouPicker, youSubject } from './you-picker'
import { type YouView } from './you-view'

/** The Você tab's state, kept in the address by the route. */
export type YouState = {
  /** Its summary or the player's games. */
  view: YouView
  onViewChange: (view: YouView) => void
  /** The player asked for; the viewer when absent or not in the numbers. */
  player: PlayerId | undefined
  onPlayerChange: (playerId: PlayerId) => void
}

/** The tabs that rank: only they read who has played enough. */
const ranks: ReadonlySet<string> = new Set<ScopedStatsTab>(['destaques', 'rankings', 'tabela'])

/**
 * The statistics of one subject (a pelada, a championship) with the same
 * pieces as the group's screen: totals and records, highlight cards, rankings
 * and the full table. What makes no sense for one subject is left out: there
 * is no period to pick, and one pelada has no calendar.
 */
export function ScopedStats<Lead extends string = never>({
  stats,
  input,
  you,
  players,
  memberships,
  viewerId,
  teamSize,
  range,
  tab,
  onTabChange,
  origin,
  empty,
  oneDay = false,
  lead,
  rankingsLead,
}: {
  stats: GroupStats
  /** What `stats` was computed from, for one player's games on the Você tab. */
  input: GroupStatsInput
  you: YouState
  players: ReadonlyMap<PlayerId, Player>
  /** The group's people, so the table tells members from outsiders; none for an open championship. */
  memberships: readonly Membership[]
  viewerId: PlayerId
  /** For the team of the period; without it the card is left out. */
  teamSize: number | undefined
  /** The days the subject spans; one pelada has none worth a calendar. */
  range: DayRange | undefined
  tab: ScopedStatsTab | Lead
  onTabChange: (tab: ScopedStatsTab | Lead) => void
  /** Where a shared card says it is from: the subject's name stands in for the period. */
  origin: CardOrigin
  /** What to say before anything was played. */
  empty: ReactNode
  /**
   * One pelada: everyone played the one day, so the tabs that rank count the
   * day's matches instead of peladas, and the records are the day's own.
   */
  oneDay?: boolean
  /**
   * A view of the same people before the numbers, on the same tabs: a
   * pelada's attribute table (its Jogadores are the people and their numbers
   * in one place). Before anything is played it is all there is to show.
   */
  lead?: { item: TabItem<Lead>; panel: ReactNode } | undefined
  /** Above the rankings, a way on to a ranking of the whole group (the pelada's Ranking geral). */
  rankingsLead?: ReactNode
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const peek = usePeek()
  const [chosenGames, setGames] = useState<GamesFilter>(automaticGames)
  const [chosenDayGames, setDayGames] = useState<DayGamesFilter>(everyDayGame)
  /* Off the tabs that rank there is no cap, so "Você" never loses its own player. */
  const ranking = ranks.has(tab)
  const games = ranking ? chosenGames : automaticGames
  const dayGames = ranking ? chosenDayGames : everyDayGame
  const needed = useMemo(() => gamesRange(games, stats), [games, stats])
  const listed = useMemo(
    () => (oneDay ? playersByGames(stats, dayGames) : capPlayers(stats, needed.max)),
    [oneDay, stats, dayGames, needed.max],
  )
  /* On one pelada the minimum is said in the day's matches: the one asked for, else any. */
  const sample: Sample | undefined = oneDay
    ? { unit: 'matches', count: dayGames.min ?? 1 }
    : undefined
  const capNote = oneDay
    ? dayGames.max === undefined
      ? undefined
      : intl.formatMessage({ id: 'stats.dayGames.capNote' }, { count: dayGames.max })
    : needed.max === undefined
      ? undefined
      : intl.formatMessage({ id: 'stats.games.capNote' }, { count: needed.max })
  const boards = useBoards(listed, players, needed.min, capNote, sample)
  /* Whose numbers Você shows: the viewer's, else whoever was picked there. */
  const subject = youSubject(stats, viewerId, you.player)
  const subjectPlayer = players.get(subject)
  const focus =
    tab === 'voce' && subject !== viewerId && subjectPlayer !== undefined
      ? { id: subject, name: displayName(subjectPlayer) }
      : undefined
  const [opened, setOpenedHere] = useState<OpenRanking>()
  const openSide = useOpenSide()
  const closeSide = useCloseSide()
  /* The ranking takes this screen's column: whatever the shell shows beside it goes. */
  function setOpened(ranking: OpenRanking | undefined): void {
    if (ranking !== undefined) closeSide?.()
    setOpenedHere(ranking)
  }
  const [sort, setSort] = useState<MetricId>('goals')
  const [tableFull, setTableFull] = useState(false)
  /* Another team than the usual is a look for now, not a setting: it is not kept. */
  const [chosenShape, setChosenShape] = useState<TeamShape>()
  const teamShape =
    chosenShape ?? (teamSize === undefined ? undefined : shapeOf(teamSize, undefined))

  /*
   * A player takes the place of an open ranking, so the two never stand side
   * by side; over the table in full screen they open to the whole screen too.
   */
  function openPlayer(playerId: PlayerId, options: PeekOptions = {}): void {
    setOpened(undefined)
    peek?.(playerId, { ...options, full: tableFull || options.full === true })
  }
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    listed,
    players,
    needed.min,
    capNote,
    sample,
  )
  const teamOpen = opened?.kind === 'highlight' && opened.id === teamBoardId
  const teamBoard = useTeamBoard(listed, players, needed.min, teamOpen, sample)
  const openBoard =
    opened?.kind === 'highlight'
      ? teamOpen
        ? teamBoard
        : boards.find((board) => board.id === opened.id)
      : metricBoard
  const dayGamesOn = oneDay && (dayGames.min !== undefined || dayGames.max !== undefined)
  /* Everyone left out by the day's filter: say so, rather than that nothing was played. */
  const nobodyInDay = dayGamesOn && listed.players.size === 0
  const dayEmpty = (
    <EmptyState
      title={intl.formatMessage({ id: 'stats.dayGames.empty' })}
      description={intl.formatMessage({ id: 'stats.dayGames.empty.hint' })}
    />
  )
  const listsOrigin: CardOrigin = dayGamesOn
    ? { ...origin, periodLabel: `${origin.periodLabel}${dot}${dayGamesLabel(intl, dayGames)}` }
    : oneDay || needed.max === undefined
      ? origin
      : {
          ...origin,
          periodLabel: `${origin.periodLabel}${dot}${intl.formatMessage(
            { id: 'stats.games.capLabel' },
            { count: needed.max },
          )}`,
        }

  const statsItems: readonly TabItem<ScopedStatsTab>[] = [
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'stats.tab.overview' }),
      icon: <LayoutDashboard className="size-4" />,
      testId: 'scoped-stats-tab-overview',
    },
    {
      value: 'voce',
      label: intl.formatMessage({ id: 'stats.tab.me' }),
      icon: <UserRound className="size-4" />,
      testId: 'scoped-stats-tab-me',
    },
    {
      value: 'destaques',
      label: intl.formatMessage({ id: 'stats.tab.highlights' }),
      icon: <Sparkles className="size-4" />,
      testId: 'scoped-stats-tab-highlights',
    },
    {
      value: 'rankings',
      label: intl.formatMessage({ id: 'stats.tab.rankings' }),
      icon: <Trophy className="size-4" />,
      testId: 'scoped-stats-tab-rankings',
    },
    {
      value: 'tabela',
      label: intl.formatMessage({ id: 'stats.tab.table' }),
      icon: <Table2 className="size-4" />,
      testId: 'scoped-stats-tab-table',
    },
  ]
  const items: readonly TabItem<ScopedStatsTab | Lead>[] =
    lead === undefined ? statsItems : [lead.item, ...statsItems]

  /* One subject has no period or sources to pick: only who has played enough, on the tabs that rank. */
  function gamesControl() {
    /* One pelada counts the day's matches, with the same labelled "?" beside it. */
    if (oneDay) {
      return <DayGamesControl stats={stats} filter={dayGames} onChange={setDayGames} />
    }
    return (
      <StatsFilters
        games={{ stats, filter: games, range: needed, onChange: setGames }}
        onClear={() => {
          setGames(automaticGames)
        }}
      />
    )
  }

  const overview = (
    <Overview
      stats={stats}
      players={players}
      range={range}
      oneDay={oneDay}
      onOpenRanking={(id) => {
        setOpened({ kind: 'metric', id })
      }}
      onOpenTable={() => {
        onTabChange('tabela')
      }}
    />
  )

  if (stats.totals.matches === 0 && stats.totals.goals === 0 && stats.players.size === 0) {
    return lead === undefined ? <div data-testid="scoped-stats-empty">{empty}</div> : lead.panel
  }

  return (
    <PeekProvider peek={openPlayer}>
      {/* It opens with its tabs: a hub puts them right under its header on a phone. */}
      <div className="lg:flex lg:items-start lg:gap-6" data-testid="scoped-stats" data-lead="">
        <div className="min-w-0 flex-1">
          <Tabs
            label={intl.formatMessage({ id: 'stats.tabs' })}
            value={tab}
            onValueChange={(next) => {
              /* A player opened from the table belongs to it. */
              if (next !== 'tabela') setTableFull(false)
              onTabChange(next)
            }}
            items={items}
          >
            {lead === undefined ? null : (
              <TabPanel value={lead.item.value} className="flex flex-col gap-4">
                {lead.panel}
              </TabPanel>
            )}
            <TabPanel value="geral">
              {openSide === undefined ? (
                overview
              ) : (
                <SideProvider
                  open={(key, render) => {
                    setOpenedHere(undefined)
                    openSide(key, render)
                  }}
                >
                  {overview}
                </SideProvider>
              )}
            </TabPanel>
            <TabPanel value="voce" className="@container flex flex-col gap-4">
              <You
                view={you.view}
                onViewChange={you.onViewChange}
                input={input}
                row={stats.players.get(subject)}
                picker={
                  <YouPicker
                    stats={stats}
                    players={players}
                    viewerId={viewerId}
                    value={subject}
                    onValueChange={you.onPlayerChange}
                  />
                }
              >
                {(recent) => (
                  <Personal
                    stats={stats}
                    players={players}
                    playerId={subject}
                    own={subject === viewerId}
                    minGames={needed.min}
                    boards={boards}
                    origin={origin}
                    range={range}
                    recent={recent}
                    onOpenRanking={setOpened}
                  />
                )}
              </You>
            </TabPanel>
            {/* Cards count columns by the room they get, which a ranking open beside them halves. */}
            <TabPanel value="destaques" className="@container flex flex-col gap-4">
              {gamesControl()}
              {nobodyInDay ? (
                dayEmpty
              ) : (
                <Highlights
                  boards={boards}
                  players={players}
                  onOpenRanking={setOpened}
                  origin={listsOrigin}
                >
                  {teamShape === undefined ? null : (
                    <BestTeam
                      stats={listed}
                      players={players}
                      shape={teamShape}
                      onShapeChange={setChosenShape}
                      minGames={needed.min}
                      {...(sample === undefined ? {} : { sample })}
                      origin={listsOrigin}
                      onOpenRanking={() => {
                        setOpened({ kind: 'highlight', id: teamBoardId })
                      }}
                    />
                  )}
                </Highlights>
              )}
              <Historic stats={stats} players={players} origin={origin} />
            </TabPanel>
            <TabPanel value="rankings" className="@container flex flex-col gap-4">
              {rankingsLead}
              {gamesControl()}
              {nobodyInDay ? (
                dayEmpty
              ) : (
                <Leaderboards
                  stats={listed}
                  players={players}
                  viewerId={viewerId}
                  minGames={needed.min}
                  {...(sample === undefined ? {} : { sample })}
                  onOpenRanking={setOpened}
                />
              )}
            </TabPanel>
            <TabPanel value="tabela" className="flex flex-col gap-4">
              {gamesControl()}
              {nobodyInDay ? (
                dayEmpty
              ) : listed.players.size === 0 ? (
                <EmptyState title={intl.formatMessage({ id: 'stats.period.empty' })} />
              ) : (
                <StatsTable
                  key={sort}
                  stats={listed.players}
                  players={players}
                  memberships={memberships}
                  minGames={needed.min}
                  {...(sample === undefined ? {} : { sample })}
                  initialSort={sort}
                  onOpenPlayer={(playerId) => {
                    if (peek) {
                      openPlayer(playerId, { tab: 'estatisticas' })
                      return
                    }
                    void navigate({
                      to: '/app/jogador/$playerId',
                      params: { playerId },
                      search: { aba: 'estatisticas' },
                    })
                  }}
                  openId={undefined}
                  fullscreen={tableFull}
                  onFullscreenChange={setTableFull}
                />
              )}
            </TabPanel>
          </Tabs>
        </div>
        {openBoard === undefined ? null : (
          <RankingPanel
            key={openBoard.id}
            board={openBoard}
            viewerId={focus?.id ?? viewerId}
            focusName={focus?.name}
            periodLabel={listsOrigin.periodLabel}
            mine={opened?.kind === 'highlight' && opened.mine === true}
            onClose={() => {
              setOpened(undefined)
            }}
            {...(opened?.kind === 'metric'
              ? {
                  onOpenTable: () => {
                    const id = opened.id
                    setOpened(undefined)
                    setSort(id)
                    onTabChange('tabela')
                  },
                }
              : {})}
          />
        )}
      </div>
    </PeekProvider>
  )
}
