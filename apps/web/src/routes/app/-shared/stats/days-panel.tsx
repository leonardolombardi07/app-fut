import { type DayStats } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { SideView } from '../side-view'
import { dayKey, occasionLink } from './occasion'

/**
 * The days behind "Dias de jogo": newest first, each leading to its pelada
 * or championship. Opened beside the stats, so the numbers stay in view.
 */
export function DaysPanel({
  days,
  periodLabel,
  onClose,
}: {
  days: readonly DayStats[]
  periodLabel: string | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const newest = [...days].sort((a, b) => (b.startsAt ?? '').localeCompare(a.startsAt ?? ''))
  return (
    <SideView
      title={intl.formatMessage({ id: 'stats.tile.days' })}
      {...(periodLabel === undefined ? {} : { kicker: periodLabel })}
      onClose={onClose}
      testId="stats-days-panel"
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="stats.days.panel.count" values={{ count: days.length }} />
      </p>
      <ul className="-mx-2 flex flex-col">
        {newest.map((day) => {
          const facts = [
            day.players === null
              ? undefined
              : intl.formatMessage({ id: 'stats.days.panel.players' }, { count: day.players }),
            day.matches === null
              ? undefined
              : intl.formatMessage({ id: 'stats.days.panel.matches' }, { count: day.matches }),
            day.goals === null
              ? undefined
              : intl.formatMessage({ id: 'common.goals' }, { count: day.goals }),
          ].filter((fact) => fact !== undefined)
          return (
            <li key={dayKey(day)}>
              <Link
                {...occasionLink(day.occasion)}
                data-testid="stats-days-panel-day"
                className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold first-letter:uppercase">
                    {day.startsAt === null
                      ? intl.formatMessage({ id: 'stats.days.panel.undated' })
                      : format.shortDay(day.startsAt)}
                  </span>
                  <span className="block truncate text-sm text-text-muted">
                    {facts.join(dot)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
              </Link>
            </li>
          )
        })}
      </ul>
    </SideView>
  )
}
