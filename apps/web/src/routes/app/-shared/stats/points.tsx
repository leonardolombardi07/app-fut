import { recordRate, resultPoints } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { FilterHelp } from './filter-help'

/** Enough of a record to count its points. */
export type Played = { games: number; won: number; drawn: number }

/** The points made and the most there were to make: what an aproveitamento divides. */
export function pointsOf(record: Played): { points: number; max: number } {
  return {
    points: record.won * resultPoints.won + record.drawn * resultPoints.drawn,
    max: record.games * resultPoints.won,
  }
}

/** "19 de 33 pontos": the aproveitamento said in the points it comes from. */
export function usePointsText(): (record: Played) => string {
  const intl = useIntl()
  return (record) => intl.formatMessage({ id: 'stats.points.of' }, pointsOf(record))
}

/**
 * How points are counted, with the reader's own numbers, beside the
 * aproveitamento: people did not know what the percentage was of.
 */
export function PointsHelp({
  record,
  tone = 'base',
  testId,
}: {
  record: Played
  tone?: 'base' | 'stage'
  testId: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const { points, max } = pointsOf(record)
  return (
    <FilterHelp
      label={intl.formatMessage({ id: 'stats.points.help' })}
      title={intl.formatMessage({ id: 'stats.metric.pointsRate' })}
      testId={testId}
      tone={tone}
    >
      <p className="text-text-muted">
        {intl.formatMessage(
          { id: 'stats.points.rule' },
          { won: resultPoints.won, drawn: resultPoints.drawn },
        )}
      </p>
      {record.games === 0 ? null : (
        <p className="mt-2 text-text-muted" data-testid={`${testId}-mine`}>
          {intl.formatMessage(
            { id: 'stats.points.yours' },
            {
              games: record.games,
              max,
              points,
              won: record.won,
              drawn: record.drawn,
              rate: format.percent(recordRate({ games: record.games, points })),
            },
          )}
        </p>
      )}
    </FilterHelp>
  )
}
