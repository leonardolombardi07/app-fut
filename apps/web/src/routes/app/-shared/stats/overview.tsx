import {
  displayName,
  type DayDetail,
  type DayStats,
  type GroupStats,
  type MatchMoment,
  type Player,
  type PlayerId,
  type Occasion,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { CalendarDays, Clock, Flame, Goal, Handshake, Users } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, unknownValue, versus } from '@/lib/punctuation'
import { Section } from '../screen'
import { Heatmap } from './heatmap'
import { occasionLink, dayKey, isDated, startOf, type DatedDay } from './occasion'
import { measureOf, measures, type DayMeasure } from './measure'

export type DayRange = { from: Date; to: Date }

/**
 * A trend drawn as a thin line over the period, oldest on the left. It only
 * decorates a tile whose number is in words; unknown days are skipped.
 */
function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]))
  if (known.length < 2) return null
  const max = Math.max(...known.map((point) => point.value), 1)
  const width = 100
  const height = 32
  const last = Math.max(values.length - 1, 1)
  const points = known.map(
    ({ value, index }) =>
      [(index / last) * width, height - 2 - (value / max) * (height - 4)] as const,
  )
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const first = points[0]
  const end = points.at(-1)
  if (!first || !end) return null
  const area = `${first[0].toFixed(1)},${String(height)} ${line} ${end[0].toFixed(1)},${String(height)}`
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      preserveAspectRatio="none"
      className="h-8 w-full"
    >
      <polygon points={area} fillOpacity={0.12} className="fill-action" />
      <polyline
        points={line}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        className="fill-none stroke-action"
      />
    </svg>
  )
}

function Tile({
  icon,
  label,
  value,
  detail,
  trend,
  testId,
}: {
  icon: ReactNode
  label: string
  value: string
  detail?: ReactNode
  trend?: readonly (number | null)[]
  testId: string
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-2" data-testid={testId}>
      <p className="flex items-center gap-2 text-sm font-semibold text-text-muted">
        <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </p>
      <p className="font-display text-4xl leading-none tabular-nums md:text-5xl">{value}</p>
      {detail === undefined ? null : <p className="text-sm text-text-muted">{detail}</p>}
      {trend === undefined ? null : <Sparkline values={trend} />}
    </Card>
  )
}

/** `oneDay`: a single pelada, where a count of days and trend lines say nothing. */
function Tiles({ stats, oneDay }: { stats: GroupStats; oneDay: boolean }) {
  const intl = useIntl()
  const format = useFormat()
  const { totals, days } = stats
  const hours = Math.floor(totals.minutes / 60)
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="stats-tiles">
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
      />
      <Tile
        testId="stats-minutes"
        icon={<Clock />}
        label={intl.formatMessage({ id: 'stats.tile.minutes' })}
        value={
          totals.timedMatches === 0
            ? unknownValue
            : intl.formatMessage(
                { id: 'stats.tile.minutes.value' },
                { hours, minutes: totals.minutes % 60 },
              )
        }
        detail={
          <FormattedMessage
            id="stats.tile.minutes.detail"
            values={{ timed: totals.timedMatches, total: totals.matches }}
          />
        }
        trend={days.map((day) => (day.timedMatches === 0 ? null : day.minutes))}
      />
      <Tile
        testId="stats-players"
        icon={<Users />}
        label={intl.formatMessage({ id: 'stats.tile.players' })}
        value={intl.formatNumber(totals.players)}
      />
    </div>
  )
}

/**
 * One bar per day, tallest at the busiest. Each bar is a link to its day and
 * a tall target; the value is in its name and in a tooltip.
 */
function DayChart({ days, measure }: { days: readonly DatedDay[]; measure: DayMeasure }) {
  const intl = useIntl()
  const format = useFormat()
  const values = days.map((day) => measureOf(day, measure))
  const max = Math.max(1, ...values.map((value) => value ?? 0))
  const labelled = days.length <= 16
  return (
    /* A bar never grows wider than a finger: a few days sit centred instead of filling the card. */
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <ol
        className="flex h-40 items-stretch justify-center gap-0.5 md:gap-1"
        data-testid="stats-day-chart"
      >
        {days.map((day, index) => {
          const value = values[index] ?? null
          const height = value === null ? 0 : Math.max(2, (value / max) * 100)
          const label = intl.formatMessage(
            { id: `stats.chart.bar.${measure}` },
            {
              day: format.shortDay(day.startsAt),
              count: value ?? 0,
              known: value === null ? 'no' : 'yes',
            },
          )
          return (
            <li key={dayKey(day)} className="flex min-w-0 max-w-16 flex-1">
              <Tooltip label={label}>
                <Link
                  {...occasionLink(day.occasion)}
                  aria-label={label}
                  className="group flex min-w-0 flex-1 flex-col justify-end gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-action"
                >
                  {labelled && value !== null ? (
                    /* Too tight for numbers above every bar on a phone. */
                    <span className="hidden text-center text-xs font-semibold text-text-muted tabular-nums md:block">
                      {intl.formatNumber(value)}
                    </span>
                  ) : null}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 10 100"
                    preserveAspectRatio="none"
                    className="min-h-0 w-full flex-1"
                  >
                    {value === null ? (
                      <line
                        x1={0}
                        x2={10}
                        y1={99}
                        y2={99}
                        strokeDasharray="2 2"
                        vectorEffect="non-scaling-stroke"
                        className="stroke-text-muted"
                      />
                    ) : (
                      <rect
                        x={0}
                        y={100 - height}
                        width={10}
                        height={height}
                        className="fill-action group-hover:opacity-80"
                      />
                    )}
                  </svg>
                </Link>
              </Tooltip>
            </li>
          )
        })}
      </ol>
      <div
        aria-hidden="true"
        className="flex justify-center gap-0.5 border-t border-border pt-1 md:gap-1"
      >
        {days.map((day, index) => {
          const previous = days[index - 1]
          const month = intl.formatDate(day.startsAt, { month: 'short' })
          const newMonth =
            previous === undefined ||
            intl.formatDate(previous.startsAt, { month: 'short' }) !== month
          return (
            <span
              key={dayKey(day)}
              className="max-w-16 min-w-0 flex-1 overflow-visible text-center text-xs whitespace-nowrap text-text-muted"
            >
              {/* Every date where there is room; on a phone, only where a month starts. */}
              {labelled ? (
                <span className="hidden md:inline">{format.date(day.startsAt)}</span>
              ) : null}
              <span className={cn(labelled && 'md:hidden')}>{newMonth ? month : null}</span>
            </span>
          )
        })}
      </div>
    </div>
  )
}

const measureLabel: Record<DayMeasure, MessageKey> = {
  players: 'stats.measure.players',
  goals: 'stats.measure.goals',
  matches: 'stats.measure.matches',
}

function DayByDay({ days: all, range }: { days: readonly DayStats[]; range: DayRange }) {
  const intl = useIntl()
  /* Championship games with no time at all have no place on a calendar. */
  const days = useMemo(() => all.filter(isDated), [all])
  const [measure, setMeasure] = useState<DayMeasure>('players')
  return (
    <Section title={intl.formatMessage({ id: 'stats.days.title' })}>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-muted">
            <FormattedMessage id="stats.days.hint" />
          </p>
          <Segmented
            label={intl.formatMessage({ id: 'stats.measure' })}
            value={measure}
            onValueChange={setMeasure}
            options={measures.map((value) => ({
              value,
              label: intl.formatMessage({ id: measureLabel[value] }),
            }))}
          />
        </div>
        {/* Side by side where there is room: the calendar at its size, the bars taking the rest. */}
        <div className="flex flex-col gap-6 xl:flex-row xl:items-end">
          <div className="min-w-0 xl:max-w-1/2 xl:shrink-0">
            <Heatmap days={days} measure={measure} from={range.from} to={range.to} />
          </div>
          <DayChart days={days} measure={measure} />
        </div>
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

function Record({
  title,
  occasion,
  children,
  testId,
}: {
  title: string
  occasion: Occasion | undefined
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
      {occasion === undefined ? (
        <Card className="flex h-full flex-col gap-2">{body}</Card>
      ) : (
        <Link
          {...occasionLink(occasion)}
          className="flex h-full min-h-11 flex-col gap-2 rounded-2xl border border-border bg-surface p-4 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
        >
          {body}
        </Link>
      )}
    </li>
  )
}

function Records({
  stats,
  players,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
}) {
  const intl = useIntl()
  const format = useFormat()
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
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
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
        <ul className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-5">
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
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  /** The calendar the period covers; without it (one pelada) there are no days to compare. */
  range: DayRange | undefined
}) {
  return (
    <div className="flex flex-col gap-6">
      <Tiles stats={stats} oneDay={range === undefined} />
      {range === undefined ? null : <DayByDay days={stats.days} range={range} />}
      <Records stats={stats} players={players} />
      {range === undefined ? null : <Logging days={stats.days} />}
    </div>
  )
}
