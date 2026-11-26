import { PlayerId, suggestedMinGames, type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarRange } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Stepper } from '@/components/ui/stepper'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { now, useGroup, useGroupInsights, usePlayers, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { absoluteUrl } from '@/lib/share'
import { Screen } from '../../../-shared/screen'
import { BestTeam } from './-index/best-team'
import { Duel } from './-index/duel'
import { Historic } from './-index/historic'
import { type CardOrigin } from './-index/highlight-card'
import { Highlights } from './-index/highlights'
import { Leaderboards } from './-index/leaderboards'
import { metricIds, type MetricId } from './-index/metrics'
import { Overview } from './-index/overview'
import { PeriodParam, paramOf, periodOf, rangeOf, samePeriod, type Period } from './-index/period'
import { PeriodSheet } from './-index/period-sheet'
import { Personal } from './-index/personal'
import { RankingPanel, type OpenRanking } from './-index/ranking-panel'
import { StatsTable } from './-index/stats-table'
import { useBoards, useMetricBoard } from './-index/use-boards'
import { useStats } from './-index/use-stats'

const Tab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
type Tab = z.infer<typeof Tab>

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  periodo: PeriodParam.optional().catch(undefined),
  /** The column the table is sorted by, when a ranking opened it. */
  ordem: z.enum(metricIds).optional().catch(undefined),
  /** The two sides of the mano a mano. Without the first, it is the viewer. */
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/grupo/$groupId/estatisticas/')({
  validateSearch: Search,
  component: StatsScreen,
})

function StatsScreen() {
  const { groupId } = Route.useParams()
  return <Stats groupId={groupId} />
}

/**
 * The screen, and beside it on a wide window the ranking someone opened: a
 * column they can widen while the cards stay in view. On a phone it is a sheet.
 */
function Stats({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const group = useGroup(groupId)
  const groupName = group?.name ?? ''
  const navigate = Route.useNavigate()
  const { aba, periodo, ordem, a, b } = Route.useSearch()
  const tab: Tab = aba ?? 'geral'
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const period = useMemo(() => periodOf(periodo), [periodo])
  const viewer = useViewer()
  const format = useFormat()
  const players = usePlayers()
  /* Computed once here and passed down: every tab reads the same history. */
  const insights = useGroupInsights(groupId)
  const { stats, allTime, years, everPlayed } = useStats(groupId, insights, period)
  const [minOverride, setMinOverride] = useState<number>()
  const [choosing, setChoosing] = useState(false)
  const [opened, setOpened] = useState<OpenRanking>()

  const mostGames = useMemo(
    () => Math.max(0, ...[...stats.players.values()].map((row) => row.games)),
    [stats.players],
  )
  const minGames = Math.min(minOverride ?? suggestedMinGames(mostGames), Math.max(1, mostGames))
  const range = useMemo(
    () => rangeOf(period, new Date(now()), firstDayOf(stats.days[0]?.session.startsAt)),
    [period, stats.days],
  )

  const boards = useBoards(stats, players, minGames)
  const metricBoard = useMetricBoard(
    opened?.kind === 'metric' ? opened.id : undefined,
    stats,
    players,
    minGames,
  )
  const openBoard =
    opened?.kind === 'highlight' ? boards.find((board) => board.id === opened.id) : metricBoard

  function go(next: {
    aba?: Tab
    periodo?: Period
    ordem?: MetricId
    duel?: { a: PlayerId | undefined; b: PlayerId | undefined }
  }): void {
    const nextTab = next.aba ?? tab
    const sides = next.duel ?? { a, b }
    void navigate({
      search: {
        aba: nextTab === 'geral' ? undefined : nextTab,
        periodo: paramOf(next.periodo ?? period),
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

  const periods: readonly { period: Period; label: string }[] = [
    { period: { kind: 'lastYear' }, label: intl.formatMessage({ id: 'stats.period.lastYear' }) },
    ...years.map((year) => ({ period: { kind: 'year', year } as const, label: String(year) })),
    { period: { kind: 'all' }, label: intl.formatMessage({ id: 'stats.period.all' }) },
  ]
  const rangeLabel =
    period.kind === 'range'
      ? intl.formatMessage(
          { id: 'stats.period.range' },
          { from: format.date(dayInstant(period.from)), to: format.date(dayInstant(period.to)) },
        )
      : undefined
  const periodLabel =
    rangeLabel ?? periods.find((option) => samePeriod(option.period, period))?.label ?? ''
  const items: readonly TabItem<Tab>[] = [
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'stats.tab.overview' }),
      testId: 'stats-tab-overview',
    },
    {
      value: 'voce',
      label: intl.formatMessage({ id: 'stats.tab.me' }),
      testId: 'stats-tab-me',
    },
    {
      value: 'duelo',
      label: intl.formatMessage({ id: 'stats.tab.duel' }),
      testId: 'stats-tab-duel',
    },
    {
      value: 'destaques',
      label: intl.formatMessage({ id: 'stats.tab.highlights' }),
      testId: 'stats-tab-highlights',
    },
    {
      value: 'rankings',
      label: intl.formatMessage({ id: 'stats.tab.rankings' }),
      testId: 'stats-tab-rankings',
    },
    {
      value: 'tabela',
      label: intl.formatMessage({ id: 'stats.tab.table' }),
      testId: 'stats-tab-table',
    },
  ]
  const empty = stats.totals.days === 0
  /** Where a shared card leads: this screen, on the tab it came from and this period. */
  function originOf(from: Tab, more: Record<string, string> = {}): CardOrigin {
    const query = new URLSearchParams({
      aba: from,
      ...(periodo === undefined ? {} : { periodo }),
      ...more,
    })
    return {
      groupName,
      periodLabel,
      url: absoluteUrl(`/app/grupo/${groupId}/estatisticas?${query.toString()}`),
    }
  }

  const first = a ?? viewer.playerId
  const duelOrigin = originOf('duelo', { a: first, ...(b === undefined ? {} : { b }) })

  return (
    <div className="lg:flex lg:items-start">
      <div className="min-w-0 flex-1">
        <Screen group={group} title={intl.formatMessage({ id: 'stats.title' })}>
          <div className="flex flex-col gap-4">
            <nav
              aria-label={intl.formatMessage({ id: 'stats.period' })}
              className="scroll-thin -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
            >
              {periods.map((option) => {
                const active = samePeriod(option.period, period)
                return (
                  <button
                    key={paramOf(option.period) ?? '12m'}
                    type="button"
                    aria-pressed={active}
                    data-testid={`stats-period-${paramOf(option.period) ?? '12m'}`}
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
                    <MinGames
                      value={minGames}
                      max={Math.max(1, mostGames)}
                      onChange={setMinOverride}
                    />
                    <Personal
                      stats={stats}
                      allTime={allTime}
                      players={players}
                      playerId={viewer.playerId}
                      minGames={minGames}
                      boards={boards}
                      origin={originOf('voce')}
                    />
                  </TabPanel>
                  <TabPanel value="duelo" className="@container flex flex-col gap-4">
                    <MinGames
                      value={minGames}
                      max={Math.max(1, mostGames)}
                      onChange={setMinOverride}
                    />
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
                    <MinGames
                      value={minGames}
                      max={Math.max(1, mostGames)}
                      onChange={setMinOverride}
                    />
                    <Highlights
                      boards={boards}
                      onOpenRanking={setOpened}
                      origin={originOf('destaques')}
                    >
                      {group === undefined ? null : (
                        <BestTeam
                          stats={stats}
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
                    <MinGames
                      value={minGames}
                      max={Math.max(1, mostGames)}
                      onChange={setMinOverride}
                    />
                    <Leaderboards
                      stats={stats}
                      players={players}
                      viewerId={viewer.playerId}
                      minGames={minGames}
                      onOpenRanking={setOpened}
                    />
                  </TabPanel>
                  <TabPanel value="tabela" className="flex flex-col gap-4">
                    <MinGames
                      value={minGames}
                      max={Math.max(1, mostGames)}
                      onChange={setMinOverride}
                    />
                    <StatsTable
                      key={ordem ?? 'goals'}
                      stats={stats.players}
                      players={players}
                      minGames={minGames}
                      initialSort={ordem ?? 'goals'}
                    />
                  </TabPanel>
                </>
              )}
            </Tabs>
          </div>
        </Screen>
      </div>
      {openBoard === undefined ? null : (
        <RankingPanel
          key={openBoard.id}
          board={openBoard}
          viewerId={viewer.playerId}
          periodLabel={periodLabel}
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
  )
}

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

function firstDayOf(instant: string | undefined): Date | undefined {
  return instant === undefined ? undefined : new Date(instant)
}

/** The fewest games for a rate to rank; one per visit, shared by rankings and table. */
function MinGames({
  value,
  max,
  onChange,
}: {
  value: number
  max: number
  onChange: (value: number) => void
}) {
  const intl = useIntl()
  return (
    <div className="w-full sm:w-96" data-testid="stats-min-games">
      <Stepper
        label={intl.formatMessage({ id: 'stats.minGames' })}
        decreaseLabel={intl.formatMessage({ id: 'stats.minGames.less' })}
        increaseLabel={intl.formatMessage({ id: 'stats.minGames.more' })}
        value={value}
        min={1}
        max={max}
        onValueChange={onChange}
        testId="stats-min-games-stepper"
      />
    </div>
  )
}
