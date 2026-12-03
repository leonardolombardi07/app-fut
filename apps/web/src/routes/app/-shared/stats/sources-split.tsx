import { type GroupStats } from '@repo/domain'
import { Trophy } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { type Sources } from './scope'
import { type SourceOptions } from './use-stats'

/** What one side of the group's games adds up to in the period. */
type Side = { count: number; days: number; matches: number; goals: number }

const none: Side = { count: 0, days: 0, matches: 0, goals: 0 }

/**
 * The period split into peladas and championships, always both: a group
 * that has not played a championship sees "0", so it knows championships
 * count here, and one that filtered a side out is told so.
 */
export function SourcesSplit({
  stats,
  sources,
  options,
}: {
  stats: GroupStats
  sources: Sources
  /** What the period holds before the filters, to tell "none played" from "filtered out". */
  options: SourceOptions
}) {
  const intl = useIntl()
  const { sessions, competitions } = useMemo(() => {
    const championships = new Set<string>()
    let peladas = none
    let cups = none
    for (const day of stats.days) {
      const add = { days: 1, matches: day.matches ?? 0, goals: day.goals ?? 0 }
      if (day.occasion.kind === 'session') {
        peladas = sum(peladas, add, 1)
      } else {
        const fresh = !championships.has(day.occasion.competitionId)
        championships.add(day.occasion.competitionId)
        cups = sum(cups, add, fresh ? 1 : 0)
      }
    }
    return { sessions: peladas, competitions: cups }
  }, [stats.days])

  function detail(kind: 'sessions' | 'competitions', side: Side): string {
    const choice = kind === 'sessions' ? sources.sessions : sources.competitions
    const exists =
      kind === 'sessions' ? options.sessions.length > 0 : options.competitions.length > 0
    if (side.count === 0 && exists && choice.kind !== 'all') {
      return intl.formatMessage({ id: 'stats.sources.filteredOut' })
    }
    if (side.count === 0) {
      return intl.formatMessage({
        id: kind === 'sessions' ? 'stats.sources.sessions.none' : 'stats.sources.competitions.none',
      })
    }
    return kind === 'sessions'
      ? intl.formatMessage(
          { id: 'stats.sources.sessions.detail' },
          { matches: side.matches, goals: side.goals },
        )
      : intl.formatMessage(
          { id: 'stats.sources.competitions.detail' },
          { days: side.days, matches: side.matches, goals: side.goals },
        )
  }

  return (
    <div className="grid grid-cols-2 gap-3" data-testid="stats-sources">
      <Part
        testId="stats-sources-sessions"
        icon={<SoccerBall className="size-4" />}
        label={intl.formatMessage({ id: 'stats.sources.sessions' })}
        value={intl.formatNumber(sessions.count)}
        detail={detail('sessions', sessions)}
      />
      <Part
        testId="stats-sources-competitions"
        icon={<Trophy className="size-4" />}
        label={intl.formatMessage({ id: 'stats.sources.competitions' })}
        value={intl.formatNumber(competitions.count)}
        detail={detail('competitions', competitions)}
      />
    </div>
  )
}

function sum(side: Side, day: Omit<Side, 'count'>, count: number): Side {
  return {
    count: side.count + count,
    days: side.days + day.days,
    matches: side.matches + day.matches,
    goals: side.goals + day.goals,
  }
}

function Part({
  icon,
  label,
  value,
  detail,
  testId,
}: {
  icon: ReactNode
  label: string
  value: string
  detail: string
  testId: string
}) {
  return (
    <div
      className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:gap-3"
      data-testid={testId}
    >
      <p className="font-display text-3xl leading-none tabular-nums">{value}</p>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <span aria-hidden="true" className="flex shrink-0 text-text-muted">
            {icon}
          </span>
          <span className="truncate">{label}</span>
        </p>
        <p className="text-sm text-text-muted">{detail}</p>
      </div>
    </div>
  )
}
