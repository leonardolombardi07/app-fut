import {
  occasionKey,
  pointsRate,
  resultPoints,
  type GroupStats,
  type PlayerDay,
  type PlayerId,
  type PlayerStats,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { unknownValue } from '@/lib/punctuation'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { reveal } from '../reveal'
import { Section } from '../screen'
import { DayChart, type DayBar } from './day-chart'
import { type BackFrom } from './back-to-player'
import { useOpenDay } from './day-panel'
import { DaysLayout } from './days-layout'
import { Heatmap, type HeatCell, type HeatValue } from './heatmap'
import { isDated, type DatedDay } from './occasion'
import { type DayRange } from './overview'
import { Sparkline } from './sparkline'

/** What one player's days are measured by. */
type Measure =
  'presence' | 'games' | 'won' | 'pointsRate' | 'goals' | 'assists' | 'minutes' | 'goalsPerGame'
const playerMeasures: readonly Measure[] = [
  'presence',
  'goals',
  'assists',
  'games',
  'won',
  'pointsRate',
  'goalsPerGame',
  'minutes',
]

const measureLabel: Record<Measure, MessageKey> = {
  presence: 'stats.measure.players',
  games: 'stats.measure.matches',
  won: 'stats.measure.won',
  pointsRate: 'stats.metric.pointsRate',
  goals: 'stats.measure.goals',
  assists: 'stats.measure.assists',
  minutes: 'stats.measure.minutes',
  goalsPerGame: 'stats.measure.goalsPerMatch',
}

/* Presence has no bar: every day played would be the same height. */
const barLabel: Record<Exclude<Measure, 'presence'>, MessageKey> = {
  games: 'stats.chart.bar.matches',
  won: 'stats.chart.bar.won',
  pointsRate: 'stats.chart.bar.pointsRate',
  goals: 'stats.chart.bar.goals',
  assists: 'stats.chart.bar.assists',
  minutes: 'stats.chart.bar.minutes',
  goalsPerGame: 'stats.chart.bar.goalsPerMatch',
}

/** A date the player played: the group's days on it, with what they did on each they played. */
type Played = readonly { day: DatedDay; mine: PlayerDay }[]

function sum(played: Played, pick: (mine: PlayerDay) => number): number {
  return played.reduce((total, { mine }) => total + pick(mine), 0)
}

/**
 * The player's measure on a date they played, `null` where the logging cannot
 * say. A day with no lineup has no games, so games, wins and goals per game
 * are unknown there rather than zero.
 */
function measureOf(played: Played, measure: Measure): number | null {
  const games = sum(played, (mine) => mine.games)
  switch (measure) {
    case 'presence':
      return 1
    case 'games':
      return games === 0 ? null : games
    case 'won':
      return games === 0 ? null : sum(played, (mine) => mine.won)
    case 'pointsRate':
      return games === 0
        ? null
        : ((sum(played, (mine) => mine.won) * resultPoints.won +
            sum(played, (mine) => mine.drawn) * resultPoints.drawn) /
            (games * resultPoints.won)) *
            100
    case 'goals':
      return played.every(({ day }) => day.goals === null)
        ? null
        : sum(played, (mine) => mine.goals)
    case 'assists':
      return played.every(({ day }) => day.matches === null)
        ? null
        : sum(played, (mine) => mine.assists)
    case 'minutes':
      return sum(played, (mine) => mine.timedGames) === 0
        ? null
        : sum(played, (mine) => mine.minutes)
    case 'goalsPerGame':
      return games === 0 ? null : sum(played, (mine) => mine.goalsInGames) / games
  }
}

/** The player's number for the whole period, `null` where the logging cannot say. */
function totalOf(row: PlayerStats, measure: Measure): number | null {
  switch (measure) {
    case 'presence':
      return row.days
    case 'games':
      return row.games
    case 'won':
      return row.games === 0 ? null : row.won
    case 'pointsRate':
      return pointsRate(row)
    case 'goals':
      return row.goals
    case 'assists':
      return row.assists
    case 'minutes':
      return row.timedGames === 0 ? null : row.minutes
    case 'goalsPerGame':
      return row.games === 0 ? null : row.goalsInGames / row.games
  }
}

/**
 * A date the player did not play. Missed only on a pelada whose head count is
 * known (presence marked or every lineup logged): a championship's games are
 * not theirs to miss, and a few scorers say nothing about who else was there.
 * `undefined`: nothing to show for them that day.
 */
function absenceOf(list: readonly DatedDay[]): HeatValue | undefined {
  const peladas = list.filter((day) => day.occasion.kind === 'session')
  if (peladas.length === 0) return undefined
  return peladas.some((day) => day.players !== null) ? { kind: 'missed' } : { kind: 'unknown' }
}

/**
 * One player's days, as the group's "Dia a dia" shows the group's: a
 * calendar of the days they played and missed, and a bar per day they played,
 * measured by what they did. Each day leads to the pelada or the
 * championship's games.
 */
export function PlayerDays({
  stats,
  playerId,
  range,
  backFrom,
}: {
  stats: GroupStats
  playerId: PlayerId
  range: DayRange
  /** Where a day opened from here leads back to, e.g. the player's panel. */
  backFrom?: BackFrom
}) {
  const intl = useIntl()
  const format = useFormat()
  /* A measure with bars, so the chart is there from the start; presence is one tap away. */
  const [measure, setMeasure] = useState<Measure>('goals')
  const days = useRef<HTMLDivElement>(null)
  const row = stats.players.get(playerId)
  const openDay = useOpenDay(stats.days, backFrom)

  /* Each date's days, oldest first, and what the player did on each. */
  const dates = useMemo(() => {
    const byDate = new Map<string, DatedDay[]>()
    for (const day of stats.days.filter(isDated)) {
      const key = localDay(new Date(day.startsAt))
      const list = byDate.get(key)
      if (list) list.push(day)
      else byDate.set(key, [day])
    }
    return [...byDate].map(([key, list]) => ({
      key,
      list,
      played: list.flatMap((day) => {
        const mine = row?.byOccasion.get(occasionKey(day.occasion))
        return mine ? [{ day, mine }] : []
      }),
    }))
  }, [stats.days, row])

  /* Peladas only: a championship has no attendance to miss. */
  const attendance = useMemo(() => {
    let played = 0
    let missed = 0
    for (const day of stats.days) {
      if (day.occasion.kind !== 'session') continue
      if (row?.occasions.has(occasionKey(day.occasion)) === true) played += 1
      else if (day.players !== null) missed += 1
    }
    return { played, total: played + missed }
  }, [stats.days, row])

  const { cells, bars } = useMemo(() => {
    function valueText(value: number): string {
      switch (measure) {
        case 'minutes':
          return format.duration(value)
        case 'goalsPerGame':
          return format.average(value)
        case 'pointsRate':
          return format.percent(value)
        case 'presence':
        case 'games':
        case 'won':
        case 'goals':
        case 'assists':
          return intl.formatNumber(value)
      }
    }
    function labelOf(startsAt: string, value: number | null): string {
      const day = format.shortDay(startsAt)
      if (measure === 'presence') {
        return intl.formatMessage({ id: 'stats.player.day.played' }, { day })
      }
      return intl.formatMessage(
        { id: barLabel[measure] },
        {
          day,
          count: value ?? 0,
          value: value === null ? '' : valueText(value),
          known: value === null ? 'no' : 'yes',
        },
      )
    }
    const cells = new Map<string, HeatCell>()
    const bars: DayBar[] = []
    for (const { key, list, played } of dates) {
      const [first] = played
      if (!first) {
        const absence = absenceOf(list)
        const [day] = list
        if (absence === undefined || !day) continue
        cells.set(key, {
          occasion: day.occasion,
          label: intl.formatMessage(
            {
              id:
                absence.kind === 'missed' ? 'stats.player.day.missed' : 'stats.player.day.unknown',
            },
            { day: format.shortDay(day.startsAt) },
          ),
          value: absence,
        })
        continue
      }
      const { startsAt } = first.day
      const value = measureOf(played, measure)
      const label = labelOf(startsAt, value)
      cells.set(key, {
        occasion: first.day.occasion,
        label,
        value: value === null ? { kind: 'unknown' } : { kind: 'value', value },
      })
      bars.push({
        key,
        occasion: first.day.occasion,
        startsAt,
        value,
        text: value === null ? '' : valueText(value),
        label,
      })
    }
    return { cells, bars }
  }, [dates, measure, intl, format])

  /* Each measure's period number and its trend, one point per date played. */
  const trends = useMemo(
    () =>
      playerMeasures.map((id) => ({
        id,
        total: row === undefined ? null : totalOf(row, id),
        /* Presence is the same on every day played: no line to draw. */
        values:
          id === 'presence'
            ? []
            : dates.flatMap(({ played }) => (played.length === 0 ? [] : [measureOf(played, id)])),
      })),
    [dates, row],
  )
  function totalText(id: Measure, value: number | null): string {
    if (value === null) return unknownValue
    switch (id) {
      case 'presence':
        return intl.formatNumber(value)
      case 'minutes':
        return format.duration(value)
      case 'goalsPerGame':
        return format.average(value)
      case 'pointsRate':
        return format.percent(value)
      case 'games':
      case 'won':
      case 'goals':
      case 'assists':
        return intl.formatNumber(value)
    }
  }

  return (
    <Section title={intl.formatMessage({ id: 'stats.days.title' })}>
      <Card className="@container flex flex-col gap-4" data-testid="player-days">
        <div className="flex flex-col gap-1">
          {attendance.total === 0 ? null : (
            <h3 className="text-lg font-semibold">
              <FormattedMessage id="profile.calendar.title" values={attendance} />
            </h3>
          )}
          <p className="text-sm text-text-muted">
            <FormattedMessage id="stats.player.days.hint" />
          </p>
        </div>
        {/*
         * The period's numbers with how they went day by day, as the group's
         * overview shows the group's; each also picks what the calendar and
         * the bars below are measured by.
         */}
        <ul
          className="grid grid-cols-2 gap-2 @xl:grid-cols-4 @6xl:grid-cols-8"
          aria-label={intl.formatMessage({ id: 'stats.measure' })}
          data-testid="player-trends"
        >
          {trends.map((trend) => (
            <li key={trend.id} className="flex">
              <button
                type="button"
                aria-pressed={measure === trend.id}
                data-testid={`player-trend-${trend.id}`}
                className={cn(
                  'flex min-h-11 w-full min-w-0 flex-col gap-1 rounded-xl border p-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
                  measure === trend.id ? 'border-action bg-surface-muted' : 'border-border',
                )}
                onClick={() => {
                  setMeasure(trend.id)
                  reveal(days)
                }}
              >
                <span className="truncate text-sm font-semibold text-text-muted">
                  {intl.formatMessage({ id: measureLabel[trend.id] })}
                </span>
                <span className="font-display text-3xl leading-none tabular-nums">
                  {totalText(trend.id, trend.total)}
                </span>
                <Sparkline values={trend.values} />
              </button>
            </li>
          ))}
        </ul>
        {/* What the numbers above re-measure: brought into view when one is pressed. */}
        <div ref={days} className="scroll-mt-4">
          <DaysLayout
            calendar={
              <Heatmap
                cells={cells}
                from={range.from}
                to={range.to}
                {...(openDay === undefined ? {} : { openDay })}
              />
            }
            chart={
              measure === 'presence' || bars.length === 0 ? null : (
                <DayChart bars={bars} {...(openDay === undefined ? {} : { openDay })} />
              )
            }
          />
        </div>
      </Card>
    </Section>
  )
}
