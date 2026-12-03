import {
  averageMatchMinutes,
  displayName,
  type DayDetail,
  type DayStats,
  type GroupStats,
  type Match,
  type MatchMoment,
  type Player,
  type PlayerId,
  type Occasion,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { CalendarDays, Clock, Flame, Goal, Handshake, Timer, Trophy, Users } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { space, unknownValue, versus } from '@/lib/punctuation'
import { useOpenSide } from '../player-peek'
import { Section } from '../screen'
import { DayPanel, useOpenDay, type OpenDay } from './day-panel'
import { DaysPanel } from './days-panel'
import { type MetricId } from './metric-ids'
import { Sparkline } from './sparkline'
import { DayChart, type DayBar } from './day-chart'
import { DaysLayout, MeasureChips } from './days-layout'
import { Heatmap, type HeatCell } from './heatmap'
import { occasionLink, dayKey, isDated, startOf, type DatedDay } from './occasion'
import { measureOf, measures, useMeasureFormat, type DayMeasure } from './measure'

export type DayRange = { from: Date; to: Date }

function Tile({
  icon,
  label,
  value,
  detail,
  trend,
  testId,
  onOpen,
}: {
  icon: ReactNode
  label: string
  value: string
  detail?: ReactNode
  trend?: readonly (number | null)[]
  testId: string
  /** Opens what the number counts beside the screen; the whole card is the button. */
  onOpen?: () => void
}) {
  const body = (
    <>
      <p className="flex items-center gap-2 text-sm font-semibold text-text-muted">
        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </p>
      <p className="font-display text-4xl leading-none tabular-nums @3xl:text-5xl">{value}</p>
      {detail === undefined ? null : <p className="text-sm text-text-muted">{detail}</p>}
      {trend === undefined ? null : <Sparkline values={trend} />}
    </>
  )
  if (onOpen !== undefined) {
    return (
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="dialog"
        onClick={onOpen}
        className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-surface p-4 text-left hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
      >
        {body}
      </button>
    )
  }
  return (
    <Card className="flex min-w-0 flex-col gap-2" data-testid={testId}>
      {body}
    </Card>
  )
}

/** What a number of the overview opens: the days behind it, a ranking, or the players. */
export type OverviewOpeners = {
  /** The ranking of a statistic, in the screen's own column. */
  onOpenRanking?: (metric: MetricId) => void
  /** Everyone's numbers, in the table. */
  onOpenTable?: () => void
}

/** `oneDay`: a single pelada, where a count of days and trend lines say nothing. */
function Tiles({
  stats,
  oneDay,
  periodLabel,
  onOpenRanking,
  onOpenTable,
}: {
  stats: GroupStats
  oneDay: boolean
  periodLabel: string | undefined
} & OverviewOpeners) {
  const intl = useIntl()
  const openSide = useOpenSide()
  const format = useFormat()
  const { totals, days } = stats

  /**
   * A number counted from the days opens them: the list over a period, the
   * day itself on a single pelada's page, where a list of one says nothing.
   */
  function daysOf(title: string): { onOpen: () => void } | Record<string, never> {
    if (openSide === undefined || days.length === 0) return {}
    const [only] = days
    return {
      onOpen: () => {
        openSide(`stats-days-${title}`, (close) =>
          oneDay && only !== undefined && days.length === 1 ? (
            <DayPanel day={only} onClose={close} />
          ) : (
            <DaysPanel days={days} title={title} periodLabel={periodLabel} onClose={close} />
          ),
        )
      },
    }
  }
  function rankingOf(metric: MetricId): { onOpen: () => void } | Record<string, never> {
    return onOpenRanking === undefined || totals.players === 0
      ? {}
      : {
          onOpen: () => {
            onOpenRanking(metric)
          },
        }
  }
  const average = averageMatchMinutes(totals)
  /* How many had played by each day: the group's reach growing over the period. */
  const reach = useMemo(() => {
    let sum = 0
    return days.map((day) => {
      sum += day.newPlayers
      return sum
    })
  }, [days])
  return (
    <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4" data-testid="stats-tiles">
      {oneDay ? null : (
        <Tile
          testId="stats-days"
          icon={<CalendarDays />}
          label={intl.formatMessage({ id: 'stats.tile.days' })}
          value={intl.formatNumber(totals.days)}
          detail={
            totals.averagePlayers === null ? undefined : (
              <FormattedMessage
                id="stats.tile.days.detail"
                values={{ count: format.average(totals.averagePlayers) }}
              />
            )
          }
          trend={days.map((day) => day.players)}
          {...daysOf(intl.formatMessage({ id: 'stats.tile.days' }))}
        />
      )}
      <Tile
        testId="stats-matches"
        icon={<Flame />}
        label={intl.formatMessage({ id: 'stats.tile.matches' })}
        value={intl.formatNumber(totals.matches)}
        detail={
          totals.matches === 0 ? undefined : (
            <FormattedMessage id="stats.tile.matches.detail" values={{ draws: totals.draws }} />
          )
        }
        trend={days.map((day) => day.matches)}
        {...daysOf(intl.formatMessage({ id: 'stats.tile.matches' }))}
      />
      <Tile
        testId="stats-goals"
        icon={<Goal />}
        label={intl.formatMessage({ id: 'stats.tile.goals' })}
        value={intl.formatNumber(totals.goals)}
        detail={
          totals.matches === 0 ? undefined : (
            <FormattedMessage
              id="stats.tile.goals.detail"
              values={{ value: format.average(totals.goalsInMatches / totals.matches) }}
            />
          )
        }
        trend={days.map((day) => day.goals)}
        {...rankingOf('goals')}
      />
      <Tile
        testId="stats-assists"
        icon={<Handshake />}
        label={intl.formatMessage({ id: 'stats.tile.assists' })}
        value={intl.formatNumber(totals.assists)}
        detail={
          totals.matches === 0 ? undefined : (
            <FormattedMessage
              id="stats.tile.assists.detail"
              values={{ value: format.average(totals.assists / totals.matches) }}
            />
          )
        }
        trend={days.map((day) => day.assists)}
        {...rankingOf('assists')}
      />
      <Tile
        testId="stats-minutes"
        icon={<Clock />}
        label={intl.formatMessage({ id: 'stats.tile.minutes' })}
        value={totals.timedMatches === 0 ? unknownValue : format.duration(totals.minutes)}
        detail={
          <FormattedMessage
            id="stats.tile.minutes.detail"
            values={{ timed: totals.timedMatches, total: totals.matches }}
          />
        }
        trend={days.map((day) => (day.timedMatches === 0 ? null : day.minutes))}
        {...(totals.timedMatches === 0
          ? {}
          : daysOf(intl.formatMessage({ id: 'stats.tile.minutes' })))}
      />
      <Tile
        testId="stats-average-match"
        icon={<Timer />}
        label={intl.formatMessage({ id: 'stats.tile.averageMatch' })}
        value={average === null ? unknownValue : format.duration(average)}
        detail={
          average === null ? undefined : <FormattedMessage id="stats.tile.averageMatch.detail" />
        }
        trend={days.map((day) => (day.timedMatches === 0 ? null : day.minutes / day.timedMatches))}
        {...(average === null ? {} : daysOf(intl.formatMessage({ id: 'stats.tile.averageMatch' })))}
      />
      <Tile
        testId="stats-hat-tricks"
        icon={<Trophy />}
        label={intl.formatMessage({ id: 'stats.tile.hatTricks' })}
        value={intl.formatNumber(totals.hatTricks)}
        detail={<FormattedMessage id="stats.tile.hatTricks.detail" />}
        trend={days.map((day) => day.hatTricks)}
        {...(totals.hatTricks === 0 ? {} : rankingOf('hatTricks'))}
      />
      <Tile
        testId="stats-players"
        icon={<Users />}
        label={intl.formatMessage({ id: 'stats.tile.players' })}
        value={intl.formatNumber(totals.players)}
        trend={reach}
        {...(onOpenTable === undefined || totals.players === 0 ? {} : { onOpen: onOpenTable })}
      />
    </div>
  )
}

const barLabel: Record<DayMeasure, MessageKey> = {
  players: 'stats.chart.bar.players',
  matches: 'stats.chart.bar.matches',
  goals: 'stats.chart.bar.goals',
  assists: 'stats.chart.bar.assists',
  minutes: 'stats.chart.bar.minutes',
  goalsPerMatch: 'stats.chart.bar.goalsPerMatch',
  averageMatch: 'stats.chart.bar.averageMatch',
  draws: 'stats.chart.bar.draws',
}

const measureLabel: Record<DayMeasure, MessageKey> = {
  players: 'stats.measure.players',
  matches: 'stats.measure.matches',
  goals: 'stats.measure.goals',
  assists: 'stats.measure.assists',
  minutes: 'stats.measure.minutes',
  goalsPerMatch: 'stats.measure.goalsPerMatch',
  averageMatch: 'stats.measure.averageMatch',
  draws: 'stats.measure.draws',
}

/** The group's days by a measure: a calendar cell per date, a bar per day. */
function useDays(days: readonly DatedDay[], measure: DayMeasure) {
  const intl = useIntl()
  const format = useFormat()
  const formatMeasure = useMeasureFormat()
  return useMemo(() => {
    function labelOf(startsAt: string, value: number | null): string {
      return intl.formatMessage(
        { id: barLabel[measure] },
        {
          day: format.shortDay(startsAt),
          count: value ?? 0,
          value: value === null ? '' : formatMeasure(value, measure),
          known: value === null ? 'no' : 'yes',
        },
      )
    }
    /* A pelada and a championship's games on one date share the cell. */
    const byDate = new Map<string, DatedDay[]>()
    for (const day of days) {
      const key = localDay(new Date(day.startsAt))
      const list = byDate.get(key)
      if (list) list.push(day)
      else byDate.set(key, [day])
    }
    const cells = new Map<string, HeatCell>()
    for (const [key, list] of byDate) {
      const [first] = list
      if (!first) continue
      const value = measureOf(list, measure)
      cells.set(key, {
        occasion: first.occasion,
        label: labelOf(first.startsAt, value),
        value: value === null ? { kind: 'unknown' } : { kind: 'value', value },
      })
    }
    const bars = days.map((day): DayBar => {
      const value = measureOf([day], measure)
      return {
        key: dayKey(day),
        occasion: day.occasion,
        startsAt: day.startsAt,
        value,
        text: value === null ? '' : formatMeasure(value, measure),
        label: labelOf(day.startsAt, value),
      }
    })
    return { cells, bars }
  }, [days, measure, intl, format, formatMeasure])
}

function DayByDay({ days: all, range }: { days: readonly DayStats[]; range: DayRange }) {
  const intl = useIntl()
  const openDay = useOpenDay(all)
  /* Championship games with no time at all have no place on a calendar. */
  const days = useMemo(() => all.filter(isDated), [all])
  const [measure, setMeasure] = useState<DayMeasure>('players')
  const { cells, bars } = useDays(days, measure)
  return (
    <Section title={intl.formatMessage({ id: 'stats.days.title' })}>
      <Card className="@container flex flex-col gap-4">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="stats.days.hint" />
        </p>
        <MeasureChips
          label={intl.formatMessage({ id: 'stats.measure' })}
          options={measures.map((value) => ({
            value,
            label: intl.formatMessage({ id: measureLabel[value] }),
          }))}
          value={measure}
          onChange={setMeasure}
        />
        <DaysLayout
          calendar={
            <Heatmap
              cells={cells}
              from={range.from}
              to={range.to}
              {...(openDay === undefined ? {} : { openDay })}
            />
          }
          chart={<DayChart bars={bars} {...(openDay === undefined ? {} : { openDay })} />}
        />
      </Card>
    </Section>
  )
}

function Score({ moment }: { moment: MatchMoment }) {
  const sides = moment.match.context.sides
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-display text-3xl leading-none tabular-nums">
        {moment.home}
        {space}
        {versus}
        {space}
        {moment.away}
      </span>
      {sides ? (
        <span className="text-sm text-text-muted">
          <FormattedMessage
            id="stats.record.teams"
            values={{ home: sides.home.name, away: sides.away.name }}
          />
        </span>
      ) : null}
    </span>
  )
}

const recordClass =
  'flex h-full min-h-11 w-full flex-col gap-2 rounded-2xl border border-border bg-surface p-4 text-left hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/**
 * A record, and what it points at: its day (and match) beside the screen,
 * still a link to the pelada; or, for a run, the ranking of runs.
 */
function Record({
  title,
  occasion,
  match,
  openDay,
  onOpen,
  children,
  testId,
}: {
  title: string
  occasion: Occasion | undefined
  match?: Match
  openDay: OpenDay | undefined
  onOpen?: (() => void) | undefined
  children: ReactNode
  testId: string
}) {
  const body = (
    <>
      <span className="text-sm font-semibold text-text-muted">{title}</span>
      {children}
    </>
  )
  return (
    <li data-testid={testId}>
      {occasion !== undefined ? (
        <Link
          {...occasionLink(occasion)}
          {...(openDay === undefined ? {} : { onClick: openDay(occasion, match) })}
          className={recordClass}
        >
          {body}
        </Link>
      ) : onOpen !== undefined ? (
        <button type="button" aria-haspopup="dialog" onClick={onOpen} className={recordClass}>
          {body}
        </button>
      ) : (
        <Card className="flex h-full flex-col gap-2">{body}</Card>
      )}
    </li>
  )
}

function Records({
  stats,
  players,
  onOpenRanking,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  onOpenRanking: ((metric: MetricId) => void) | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const openDay = useOpenDay(stats.days)
  const { records } = stats
  const longest = useMemo(() => {
    let best: { playerId: PlayerId; run: number } | undefined
    let tied = 0
    for (const row of stats.players.values()) {
      if (row.bestRun < 2) continue
      if (!best || row.bestRun > best.run) {
        best = { playerId: row.playerId, run: row.bestRun }
        tied = 0
      } else if (row.bestRun === best.run) tied += 1
    }
    return best ? { ...best, tied } : undefined
  }, [stats.players])

  function when(occasion: Occasion): string {
    const startsAt = startOf(stats.days, occasion)
    return startsAt === undefined ? '' : format.shortDay(startsAt)
  }
  const items: ReactNode[] = []
  if (records.biggestWin) {
    items.push(
      <Record
        key="win"
        testId="record-biggest-win"
        title={intl.formatMessage({ id: 'stats.record.biggestWin' })}
        occasion={records.biggestWin.occasion}
        match={records.biggestWin.match}
        openDay={openDay}
      >
        <Score moment={records.biggestWin} />
        <span className="text-sm text-text-muted">{when(records.biggestWin.occasion)}</span>
      </Record>,
    )
  }
  if (records.mostGoalsMatch) {
    items.push(
      <Record
        key="match"
        testId="record-most-goals-match"
        title={intl.formatMessage({ id: 'stats.record.mostGoalsMatch' })}
        occasion={records.mostGoalsMatch.occasion}
        match={records.mostGoalsMatch.match}
        openDay={openDay}
      >
        <Score moment={records.mostGoalsMatch} />
        <span className="text-sm text-text-muted">{when(records.mostGoalsMatch.occasion)}</span>
      </Record>,
    )
  }
  if (records.mostGoalsDay) {
    items.push(
      <Record
        key="day"
        testId="record-most-goals-day"
        title={intl.formatMessage({ id: 'stats.record.mostGoalsDay' })}
        occasion={records.mostGoalsDay.occasion}
        openDay={openDay}
      >
        <span className="font-display text-3xl leading-none tabular-nums">
          <FormattedMessage
            id="stats.record.goals"
            values={{ count: records.mostGoalsDay.goals }}
          />
        </span>
        <span className="text-sm text-text-muted">{when(records.mostGoalsDay.occasion)}</span>
      </Record>,
    )
  }
  const bestDayPlayer = records.bestDay ? players.get(records.bestDay.playerId) : undefined
  if (records.bestDay && bestDayPlayer) {
    items.push(
      <Record
        key="player-day"
        testId="record-best-day"
        title={intl.formatMessage({ id: 'stats.record.bestDay' })}
        occasion={records.bestDay.occasion}
        openDay={openDay}
      >
        <span className="font-display text-3xl leading-none tabular-nums">
          <FormattedMessage id="stats.record.goals" values={{ count: records.bestDay.goals }} />
        </span>
        <span className="text-sm text-text-muted">
          <FormattedMessage
            id="stats.record.by"
            values={{ name: displayName(bestDayPlayer), day: when(records.bestDay.occasion) }}
          />
        </span>
      </Record>,
    )
  }
  const runner = longest ? players.get(longest.playerId) : undefined
  if (longest && runner) {
    items.push(
      <Record
        key="run"
        testId="record-run"
        title={intl.formatMessage({ id: 'stats.record.run' })}
        occasion={undefined}
        openDay={undefined}
        onOpen={
          onOpenRanking === undefined
            ? undefined
            : () => {
                onOpenRanking('bestRun')
              }
        }
      >
        <span className="font-display text-3xl leading-none tabular-nums">
          <FormattedMessage id="stats.record.wins" values={{ count: longest.run }} />
        </span>
        <span className="text-sm text-text-muted">
          <FormattedMessage
            id="stats.record.runBy"
            values={{ name: displayName(runner), others: longest.tied }}
          />
        </span>
      </Record>,
    )
  }
  if (items.length === 0) return null
  return (
    <Section title={intl.formatMessage({ id: 'stats.records.title' })}>
      <ul className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-5">
        {items}
      </ul>
    </Section>
  )
}

const detailOrder: readonly DayDetail[] = ['full', 'matches', 'scorers', 'total', 'none']

/**
 * How the period's days were written down. The numbers above are only as good
 * as this, so it is shown rather than hidden.
 */
function Logging({ days }: { days: readonly DayStats[] }) {
  const intl = useIntl()
  const counts = new Map<DayDetail, number>()
  for (const day of days) counts.set(day.detail, (counts.get(day.detail) ?? 0) + 1)
  const total = days.length
  return (
    <Section title={intl.formatMessage({ id: 'stats.logging.title' })}>
      <Card className="flex flex-col gap-3" data-testid="stats-logging">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="stats.logging.hint" />
        </p>
        <ul className="grid grid-cols-1 gap-x-6 gap-y-3 @2xl:grid-cols-2 @6xl:grid-cols-5">
          {detailOrder.map((detail) => {
            const count = counts.get(detail) ?? 0
            return (
              <li key={detail} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold">
                    {intl.formatMessage({ id: `stats.logging.${detail}` })}
                  </span>
                  <span className="text-text-muted tabular-nums">
                    <FormattedMessage id="stats.logging.count" values={{ count, total }} />
                  </span>
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 4"
                  preserveAspectRatio="none"
                  className="h-2 w-full overflow-hidden rounded-full"
                >
                  <rect x={0} y={0} width={100} height={4} className="fill-border" />
                  <rect
                    x={0}
                    y={0}
                    width={total === 0 ? 0 : (count / total) * 100}
                    height={4}
                    className={cn(detail === 'none' ? 'fill-text-muted' : 'fill-action')}
                  />
                </svg>
              </li>
            )
          })}
        </ul>
      </Card>
    </Section>
  )
}

/** The group as a whole: totals with their trend, the days, records and how it was logged. */
export function Overview({
  stats,
  players,
  range,
  periodLabel,
  onOpenRanking,
  onOpenTable,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  /** The calendar the period covers; without it (one pelada) there are no days to compare. */
  range: DayRange | undefined
  /** What the numbers cover, said again on what a card opens. */
  periodLabel?: string
} & OverviewOpeners) {
  return (
    <div className="@container flex flex-col gap-6">
      <Tiles
        stats={stats}
        oneDay={range === undefined}
        periodLabel={periodLabel}
        {...(onOpenRanking === undefined ? {} : { onOpenRanking })}
        {...(onOpenTable === undefined ? {} : { onOpenTable })}
      />
      {range === undefined ? null : <DayByDay days={stats.days} range={range} />}
      <Records stats={stats} players={players} onOpenRanking={onOpenRanking} />
      {range === undefined ? null : <Logging days={stats.days} />}
    </div>
  )
}
