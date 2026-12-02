import { occasionKey, type GroupStats, type PlayerDay, type PlayerId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { Section } from '../screen'
import { DayChart, type DayBar } from './day-chart'
import { DaysLayout, MeasureChips } from './days-layout'
import { Heatmap, type HeatCell, type HeatValue } from './heatmap'
import { isDated, type DatedDay } from './occasion'
import { type DayRange } from './overview'

/** What one player's days are measured by. */
type Measure = 'presence' | 'games' | 'won' | 'goals' | 'assists' | 'minutes' | 'goalsPerGame'
const playerMeasures: readonly Measure[] = [
  'presence',
  'games',
  'won',
  'goals',
  'assists',
  'minutes',
  'goalsPerGame',
]

const measureLabel: Record<Measure, MessageKey> = {
  presence: 'stats.measure.players',
  games: 'stats.measure.matches',
  won: 'stats.measure.won',
  goals: 'stats.measure.goals',
  assists: 'stats.measure.assists',
  minutes: 'stats.measure.minutes',
  goalsPerGame: 'stats.measure.goalsPerMatch',
}

/* Presence has no bar: every day played would be the same height. */
const barLabel: Record<Exclude<Measure, 'presence'>, MessageKey> = {
  games: 'stats.chart.bar.matches',
  won: 'stats.chart.bar.won',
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
}: {
  stats: GroupStats
  playerId: PlayerId
  range: DayRange
}) {
  const intl = useIntl()
  const format = useFormat()
  const [measure, setMeasure] = useState<Measure>('presence')
  const row = stats.players.get(playerId)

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
        <MeasureChips
          label={intl.formatMessage({ id: 'stats.measure' })}
          options={playerMeasures.map((value) => ({
            value,
            label: intl.formatMessage({ id: measureLabel[value] }),
          }))}
          value={measure}
          onChange={setMeasure}
        />
        <DaysLayout
          calendar={<Heatmap cells={cells} from={range.from} to={range.to} />}
          chart={measure === 'presence' || bars.length === 0 ? null : <DayChart bars={bars} />}
        />
      </Card>
    </Section>
  )
}
