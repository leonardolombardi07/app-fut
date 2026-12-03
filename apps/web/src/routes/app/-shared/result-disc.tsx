import type { PlayResult } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/** Wins, draws and losses, of a player, a pair or a day. */
export type ResultCounts = { won: number; drawn: number; lost: number }

const results: readonly PlayResult[] = ['won', 'drawn', 'lost']

const sizeClass = {
  /** Inline with a line of text. */
  sm: 'h-5 min-w-5 px-1 text-xs',
  /** A mark of its own, at the start of a match line. */
  md: 'h-7 min-w-7 px-1.5 text-sm',
} as const

/**
 * One result as an outlined disc: its letter, after a count when there is one.
 * A count of three digits widens it into a pill. Neutral on purpose: it takes
 * the ink of the text around it, so it reads on a card and on the stage alike.
 */
export function ResultDisc({
  result,
  count,
  size = 'sm',
  className,
}: {
  result: PlayResult
  count?: number
  size?: keyof typeof sizeClass
  className?: string
}) {
  const intl = useIntl()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-current/40 leading-none font-semibold tabular-nums',
        sizeClass[size],
        className,
      )}
    >
      <span aria-hidden="true">
        {count === undefined ? null : intl.formatNumber(count)}
        <FormattedMessage id={`stats.result.${result}`} />
      </span>
      <span className="sr-only">
        {count === undefined ? (
          <FormattedMessage id={`matchHistory.result.${result}`} />
        ) : (
          <FormattedMessage id={`stats.result.count.${result}`} values={{ count }} />
        )}
      </span>
    </span>
  )
}

/** Wins, draws and losses as three discs, in that order. `only` leaves out what is said elsewhere. */
export function ResultRecord({
  record,
  only = results,
  className,
}: {
  record: ResultCounts
  only?: readonly PlayResult[]
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-1 align-middle', className)}>
      {only.map((result) => (
        <ResultDisc key={result} result={result} count={record[result]} />
      ))}
    </span>
  )
}

/** Whether two records say the same, either of them possibly absent. */
export function sameRecord(a: ResultCounts | undefined, b: ResultCounts | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return a.won === b.won && a.drawn === b.drawn && a.lost === b.lost
}

/** Only the record of a larger row, so it can be kept and compared on its own. */
export function countsOf(row: ResultCounts): ResultCounts {
  return { won: row.won, drawn: row.drawn, lost: row.lost }
}
