import { pointsRate, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { Section } from '../../-shared/screen'
import { type Period } from '../../-shared/stats/period'
import { useCareer } from '../-shared/use-career'

/** Module scope, so the career is not recomputed on every render. */
const everything: Period = { kind: 'all' }

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-display text-4xl leading-none tabular-nums">{value}</span>
      <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
        {label}
      </span>
    </div>
  )
}

/**
 * The person's numbers across every group, since their first game: the four
 * people ask about, and the two ways in: the statistics and the games one by
 * one. A group's own home has the same card for that group's year.
 */
export function Numbers({
  viewerId,
  quiet = false,
}: {
  viewerId: PlayerId
  /** Says nothing while there is nothing to show, for someone in no group. */
  quiet?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const { row } = useCareer(viewerId, everything, undefined)
  const rate = row === undefined ? null : pointsRate(row)
  if (quiet && row === undefined) return null
  return (
    <Section title={intl.formatMessage({ id: 'you.numbers.title' })}>
      <Card className="@container flex flex-col gap-4" data-testid="you-numbers">
        {row === undefined ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="you.numbers.none" />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="you.numbers.hint" />
            </p>
            {/* Four across only where every label fits whole; else two by two. */}
            <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
              <Figure
                label={intl.formatMessage({ id: 'home.mine.games' })}
                value={intl.formatNumber(row.games)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.goals' })}
                value={intl.formatNumber(row.goals)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.assists' })}
                value={intl.formatNumber(row.assists)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.rate' })}
                value={rate === null ? unknownValue : format.percent(rate)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/app/voce/estatisticas"
                data-testid="you-numbers-stats"
                className={buttonClass({ variant: 'secondary' })}
              >
                <FormattedMessage id="you.numbers.open" />
              </Link>
              <Link
                to="/app/voce/estatisticas"
                search={{ aba: 'jogos' }}
                data-testid="you-numbers-games"
                className={buttonClass({ variant: 'secondary' })}
              >
                <FormattedMessage id="you.numbers.games" />
              </Link>
            </div>
          </>
        )}
      </Card>
    </Section>
  )
}
