import { type PlayerStats } from '@repo/domain'
import { type MouseEvent, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useMetricFormat } from './metric-format'
import { metricFamiliesFor, metrics, type MetricId, type MetricView } from './metrics'
import { useMetricScope } from './metric-scope'

/**
 * One player's numbers, every one the view shows, in the catalogue's order
 * and families: the same list on Voce and on the player's page. A number the
 * data cannot say is a dash, never 0.
 */
export function MetricGroups({
  view,
  row,
  noteOf,
  openerOf,
  shows = () => true,
  heading: Heading = 'h3',
  testId,
}: {
  view: MetricView
  /** None: nothing counted for them, so every number is a dash. */
  row: PlayerStats | undefined
  /** Said under the value: a place in the ranking, what it is out of. */
  noteOf?: (id: MetricId) => ReactNode
  /** What pressing the number opens; none, and it is not a button. */
  openerOf?: (id: MetricId) => ((event: MouseEvent) => void) | undefined
  /** For what the screen's own filters already rule out. */
  shows?: (id: MetricId) => boolean
  /** The families' headings, one level under what the list sits in. */
  heading?: 'h3' | 'h4'
  testId: string
}) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const families = metricFamiliesFor(view, useMetricScope()).flatMap((family) => {
    const ids = family.ids.filter(shows)
    return ids.length === 0 ? [] : [{ group: family.group, ids }]
  })
  return (
    <div className="@container flex flex-col gap-5" data-testid={testId}>
      {families.map(({ group, ids }) => (
        <section key={group} className="flex flex-col gap-2">
          <Heading className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            {intl.formatMessage({ id: `stats.table.group.${group}` })}
          </Heading>
          <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-4 @6xl:grid-cols-6">
            {ids.map((id) => {
              const metric = metrics[id]
              const value = row === undefined ? null : metric.value(row)
              const note = noteOf?.(id)
              const open = openerOf?.(id)
              const body = (
                <>
                  <span className="truncate text-sm text-text-muted">
                    {intl.formatMessage({ id: metric.label })}
                  </span>
                  <span className="font-display text-3xl leading-none tabular-nums">
                    {formatValue(metric, value)}
                  </span>
                  {note === undefined || note === '' ? null : (
                    <span className="truncate text-xs text-text-muted">{note}</span>
                  )}
                </>
              )
              const tileClass =
                'flex h-full w-full min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-3 text-left'
              return (
                <li key={id} className="min-w-0" data-testid={`${testId}-${id}`}>
                  {open === undefined ? (
                    <div className={tileClass}>{body}</div>
                  ) : (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={open}
                      className={cn(
                        tileClass,
                        'min-h-11 hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
                      )}
                    >
                      {body}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
