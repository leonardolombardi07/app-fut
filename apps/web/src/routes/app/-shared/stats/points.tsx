import { recordRate, resultPoints } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { type ResultCounts } from '../result-disc'
import { FilterHelp } from './filter-help'

/** Enough of a record to count its points. */
export type Played = { games: number; won: number; drawn: number }

/**
 * What a card's points are, so it can say how they are counted: an
 * aproveitamento (`rate`, out of the 3 and 1 of each game), or how far one
 * moves another's (`lift`, in percentage points), with the board's rule.
 */
export type PointsNote = { kind: 'rate' } | { kind: 'lift'; rule: string }

/** A record as its games, wins and draws. */
export function playedOf(record: ResultCounts): Played {
  return { games: record.won + record.drawn + record.lost, won: record.won, drawn: record.drawn }
}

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
  short = false,
}: {
  /** Whose numbers to work through; left out, only the rule is said. */
  record?: Played | undefined
  tone?: 'base' | 'stage'
  testId: string
  /** On a narrow tile: "Como contam?" alone. */
  short?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <FilterHelp
      label={intl.formatMessage({ id: short ? 'stats.points.help.short' : 'stats.points.help' })}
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
      {record === undefined || record.games === 0 ? null : (
        <p className="mt-2 text-text-muted" data-testid={`${testId}-mine`}>
          {intl.formatMessage(
            { id: 'stats.points.yours' },
            {
              ...pointsOf(record),
              games: record.games,
              won: record.won,
              drawn: record.drawn,
              rate: format.percent(
                recordRate({ games: record.games, points: pointsOf(record).points }),
              ),
            },
          )}
        </p>
      )}
    </FilterHelp>
  )
}

/**
 * The "?" right beside a card's points: an aproveitamento worked through with
 * the card's own record, or what "+40 pp" measures. People read both as a
 * mystery.
 */
export function CardPointsHelp({
  note,
  record,
  testId,
}: {
  note: PointsNote
  /** The record the card shows, when it is everyone's on the card. */
  record?: ResultCounts | undefined
  testId: string
}) {
  const intl = useIntl()
  if (note.kind === 'rate') {
    return (
      <PointsHelp
        record={record === undefined ? undefined : playedOf(record)}
        tone="stage"
        testId={testId}
      />
    )
  }
  return (
    <FilterHelp
      label={intl.formatMessage({ id: 'stats.points.help' })}
      title={intl.formatMessage({ id: 'stats.points.lift.title' })}
      testId={testId}
      tone="stage"
    >
      <p className="text-text-muted">{intl.formatMessage({ id: 'stats.points.lift' })}</p>
      <p className="mt-2 text-text-muted">{note.rule}</p>
      <p className="mt-2 text-text-muted">
        {intl.formatMessage(
          { id: 'stats.points.rule' },
          { won: resultPoints.won, drawn: resultPoints.drawn },
        )}
      </p>
    </FilterHelp>
  )
}
