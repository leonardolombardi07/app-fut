import { GroupId, displayName } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarRange, LayoutDashboard, ListOrdered } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { z } from 'zod'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { cn } from '@/lib/cn'
import { useOwnSubjects, now, useMembershipsOf, useNow, usePlayer, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../../-shared/player-avatar'
import { Screen } from '../../-shared/screen'
import { DayClocksProvider } from '../../-shared/stats/day-clocks'
import { MatchHistory } from '../../-shared/stats/match-history'
import {
  PeriodParam,
  paramOf,
  periodOf,
  quickRange,
  rangeOf,
  samePeriod,
  type Period,
} from '../../-shared/stats/period'
import { PeriodSheet } from '../../-shared/stats/period-sheet'
import { useCareer } from '../-shared/use-career'
import { GroupMark } from '../../-shared/group-mark'
import { Summary } from './-index/summary'

const Tab = z.enum(['resumo', 'jogos'])
type Tab = z.infer<typeof Tab>

const Search = z.object({
  aba: Tab.optional().catch(undefined),
  /** Without one it is everything: a person's own numbers start at their first game. */
  periodo: PeriodParam.optional().catch(undefined),
  grupo: GroupId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/voce/estatisticas/')({
  head: () => pageHead({ title: 'meta.you.stats.title' }),
  validateSearch: Search,
  component: CareerScreen,
})

const everything: Period = { kind: 'all' }

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

const chipStrip = 'scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0'

/** It reads the viewer only: nobody else's numbers across groups are shown anywhere. */
function CareerScreen() {
  const intl = useIntl()
  const at = useNow()
  const format = useFormat()
  const navigate = Route.useNavigate()
  const { aba, periodo, grupo } = Route.useSearch()
  const tab: Tab = aba ?? 'resumo'
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId, useOwnSubjects())
  const memberships = useMembershipsOf(viewer.playerId, useOwnSubjects())
  /* Stable while the address is, so the statistics are not recomputed on every render. */
  const period = useMemo(
    () => (periodo === undefined ? everything : periodOf(periodo, new Date(now()))),
    [periodo],
  )
  const career = useCareer(viewer.playerId, period, grupo)
  const { stats, row, history: days } = career
  const { groupById, closed, closedDays } = career
  const memberOf = useMemo(
    () => new Set(memberships.map((membership) => membership.groupId)),
    [memberships],
  )

  const [choosing, setChoosing] = useState(false)
  const firstDay = stats.days.find((day) => day.startsAt !== null)?.startsAt ?? undefined
  const range = useMemo(
    () => rangeOf(period, new Date(now()), firstDay === undefined ? undefined : new Date(firstDay)),
    [period, firstDay],
  )

  function go(next: { aba?: Tab; periodo?: Period; grupo?: GroupId | null }): void {
    const nextTab = next.aba ?? tab
    const nextPeriod = next.periodo ?? period
    void navigate({
      search: {
        aba: nextTab === 'resumo' ? undefined : nextTab,
        periodo: nextPeriod.kind === 'all' ? undefined : paramOf(nextPeriod),
        grupo: next.grupo === undefined ? grupo : (next.grupo ?? undefined),
      },
      replace: true,
      resetScroll: false,
    })
  }

  const name = player ? displayName(player) : ''
  const header = {
    title: intl.formatMessage({ id: 'career.title' }),
    kicker: name === '' ? undefined : name,
    mark: player ? <PlayerAvatar player={player} /> : <Avatar initials="" />,
    back: { to: '/app/voce' } as const,
  }

  if (!career.everPlayed) {
    return (
      <Screen {...header}>
        <EmptyState
          title={intl.formatMessage({ id: 'career.empty.title' })}
          description={intl.formatMessage({ id: 'career.empty.hint' })}
        />
      </Screen>
    )
  }

  const thisYear = new Date(at).getFullYear()
  const periods: readonly { period: Period; label: string }[] = [
    { period: everything, label: intl.formatMessage({ id: 'stats.period.all' }) },
    {
      period: quickRange('thisMonth', new Date(at)),
      label: intl.formatMessage({ id: 'stats.period.thisMonth' }),
    },
    {
      period: quickRange('lastMonth', new Date(at)),
      label: intl.formatMessage({ id: 'stats.period.lastMonth' }),
    },
    ...career.years.map((year) => ({
      period: { kind: 'year', year } as const,
      label: String(year),
    })),
    ...(career.years.includes(thisYear) || career.years.includes(thisYear - 1)
      ? [
          {
            period: { kind: 'lastYear' } as const,
            label: intl.formatMessage({ id: 'stats.period.lastYear' }),
          },
        ]
      : []),
  ]
  const rangeLabel =
    period.kind === 'range'
      ? intl.formatMessage(
          { id: 'stats.period.range' },
          { from: format.date(dayInstant(period.from)), to: format.date(dayInstant(period.to)) },
        )
      : undefined
  const periodLabel =
    periods.find((option) => samePeriod(option.period, period))?.label ?? rangeLabel ?? ''
  const pickedGroup = grupo === undefined ? undefined : groupById.get(grupo)
  const kicker = `${periodLabel}${dot}${pickedGroup?.name ?? intl.formatMessage({ id: 'career.kicker.all' })}`

  const items: readonly TabItem<Tab>[] = [
    {
      value: 'resumo',
      label: intl.formatMessage({ id: 'matchHistory.view.summary' }),
      icon: <LayoutDashboard className="size-4" />,
      testId: 'career-tab-summary',
    },
    {
      value: 'jogos',
      label: intl.formatMessage({ id: 'matchHistory.view.games' }),
      icon: <ListOrdered className="size-4" />,
      testId: 'career-tab-games',
    },
  ]

  return (
    <Screen {...header}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center xl:gap-x-8">
          {/* Only someone who played in more than one place has a group to pick. */}
          {career.groups.length > 1 ? (
            <nav aria-label={intl.formatMessage({ id: 'career.group' })} className={chipStrip}>
              <button
                type="button"
                aria-pressed={grupo === undefined}
                data-testid="career-group-all"
                className={chipClass(grupo === undefined)}
                onClick={() => {
                  go({ grupo: null })
                }}
              >
                {intl.formatMessage({ id: 'career.group.all' })}
              </button>
              {career.groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={grupo === group.id}
                  data-testid={`career-group-${group.id}`}
                  className={chipClass(grupo === group.id)}
                  onClick={() => {
                    go({ grupo: group.id })
                  }}
                >
                  <GroupMark
                    group={group}
                    size="sm"
                    zoomable={false}
                    className="-ml-2 size-6 rounded-md text-xs"
                  />
                  {group.name}
                </button>
              ))}
            </nav>
          ) : null}
          <nav aria-label={intl.formatMessage({ id: 'stats.period' })} className={chipStrip}>
            {periods.map((option) => {
              const active = samePeriod(option.period, period)
              return (
                <button
                  key={paramOf(option.period)}
                  type="button"
                  aria-pressed={active}
                  data-testid={`career-period-${paramOf(option.period)}`}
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
              data-testid="career-period-custom"
              className={chipClass(period.kind === 'range')}
              onClick={() => {
                setChoosing(true)
              }}
            >
              <CalendarRange aria-hidden="true" className="size-4" />
              {rangeLabel ?? intl.formatMessage({ id: 'stats.period.custom' })}
            </button>
          </nav>
        </div>
        <PeriodSheet
          open={choosing}
          onOpenChange={setChoosing}
          current={period}
          onApply={(next) => {
            setChoosing(false)
            go({ periodo: next })
          }}
        />

        {/* Another cut is asked: the last one stays drawn, dimmed, until it comes. */}
        <div
          aria-busy={career.pending}
          className={cn('transition-opacity', career.pending && 'opacity-60')}
        >
          <Tabs
            label={intl.formatMessage({ id: 'career.tabs' })}
            value={tab}
            onValueChange={(next) => {
              go({ aba: next })
            }}
            items={items}
          >
            {row === undefined ? (
              <div className="pt-4">
                <EmptyState
                  title={intl.formatMessage({ id: 'career.period.empty' })}
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        go({ periodo: everything, grupo: null })
                      }}
                    >
                      {intl.formatMessage({ id: 'stats.period.seeAll' })}
                    </Button>
                  }
                />
              </div>
            ) : (
              /* Each day on its own group's clock (C25.16). */
              <DayClocksProvider value={career.clocks}>
                <TabPanel value="resumo" className="@container">
                  <Summary
                    name={name}
                    kicker={kicker}
                    stats={stats}
                    row={row}
                    days={days}
                    playerId={viewer.playerId}
                    groups={groupById}
                    memberOf={memberOf}
                    closed={closed}
                    closedDays={closedDays}
                    byGroup={grupo === undefined}
                    range={range}
                    onSeeGames={() => {
                      go({ aba: 'jogos' })
                    }}
                  />
                </TabPanel>
                <TabPanel value="jogos">
                  <MatchHistory
                    days={days}
                    groups={career.groups.length > 1 ? groupById : undefined}
                    closed={closed}
                  />
                </TabPanel>
              </DayClocksProvider>
            )}
          </Tabs>
        </div>
      </div>
    </Screen>
  )
}
