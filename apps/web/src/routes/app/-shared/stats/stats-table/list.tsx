import { displayName } from '@repo/domain'
import { type Row, type SortingState } from '@tanstack/react-table'
import { ArrowDownUp, ChevronDown, Trophy } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { colon, unknownValue } from '@/lib/punctuation'
import { PlayerAvatar } from '../../player-avatar'
import { metricFamiliesFor, metrics, type MetricId } from '../metrics'
import { useMetricScope } from '../metric-scope'
import { useMetricFormat } from '../metric-format'
import { type Sample } from '../sample'
import { type Features, type TableMeta, type TableRow } from './columns'
import { bestFirst, metricOf } from './filters'

/*
 * The rankings' list: the same TanStack rows as their table, so switching
 * views keeps the search, the filters and the order, as Atributos does.
 */

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

/** The statistic the list is ranked by, in the catalogue's families; the name last. */
export function SortMenu({
  sorting,
  onSortingChange,
}: {
  sorting: SortingState
  onSortingChange: (sorting: SortingState) => void
}) {
  const intl = useIntl()
  const scope = useMetricScope()
  const current = sorting[0]?.id ?? 'goals'
  const metric = metricOf(current)
  const heading = intl.formatMessage({ id: 'attribute.list.sort' })
  const label = intl.formatMessage({
    id: metric === undefined ? 'stats.table.player' : metrics[metric].label,
  })
  function pick(id: string): void {
    const picked = metricOf(id)
    onSortingChange(bestFirst(picked ?? 'player'))
  }
  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          data-testid="stats-list-sort"
          className={cn(chipClass(true), 'mr-1 max-w-48 shrink-0 max-md:min-w-11')}
        >
          <ArrowDownUp aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">
            {heading}
            {colon}
          </span>
          <span className="truncate">{label}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </button>
      }
    >
      {metricFamiliesFor('list', scope).map(({ group, ids }) => (
        <MenuRadioGroup
          key={group}
          value={ids.some((id) => id === current) ? current : undefined}
          onValueChange={pick}
          heading={intl.formatMessage({ id: `stats.table.group.${group}` })}
        >
          {ids.map((id: MetricId) => (
            <MenuRadioItem key={id} value={id} testId={`stats-list-sort-${id}`}>
              {intl.formatMessage({ id: metrics[id].label })}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      ))}
      <MenuRadioGroup value={current === 'player' ? current : undefined} onValueChange={pick}>
        <MenuRadioItem value="player" testId="stats-list-sort-player">
          {intl.formatMessage({ id: 'stats.table.player' })}
        </MenuRadioItem>
      </MenuRadioGroup>
    </Menu>
  )
}

/** The whole line opens the player, beside the list or, on a phone, in a sheet. */
export function StatsList({
  rows,
  meta,
  sortId,
  sample,
}: {
  rows: readonly Row<Features, TableRow>[]
  meta: TableMeta
  sortId: string | undefined
  sample: Sample
}) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const metric = sortId === undefined ? undefined : metricOf(sortId)
  return (
    <ol className="divide-y divide-border" data-testid="stats-list">
      {rows.map((row) => {
        const { player, stats } = row.original
        const open = meta.openId === player.id
        const place = meta.places.get(row.id)
        const medal = meta.podium && place !== undefined ? medals[place - 1] : undefined
        const value = metric === undefined ? null : (row.original.values.get(metric) ?? null)
        /* Below the minimum it is shown muted, as the table does, and has no place. */
        const ranked = metric !== undefined && row.original.ranked.has(metric)
        return (
          <li key={row.id} className={cn(open && 'bg-surface-muted')}>
            <button
              type="button"
              data-testid={`stats-list-row-${player.id}`}
              aria-current={open || undefined}
              className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
              onClick={() => {
                meta.openPlayer(player.id)
              }}
            >
              <span className="inline-flex w-6 shrink-0 justify-end text-xs text-text-muted tabular-nums">
                {medal === undefined ? (
                  (place ?? unknownValue)
                ) : (
                  <>
                    <Trophy aria-hidden="true" className={cn('size-4', medal)} />
                    <span className="sr-only">{place}</span>
                  </>
                )}
              </span>
              <PlayerAvatar player={player} zoomable={false} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{displayName(player)}</span>
                <span className="truncate text-sm text-text-muted">
                  <FormattedMessage
                    id="stats.ranking.sample"
                    values={{ games: stats.games, days: stats.days, unit: sample.unit }}
                  />
                </span>
              </span>
              {metric === undefined ? null : (
                <span className="flex max-w-24 shrink-0 flex-col items-end">
                  <span className="max-w-full truncate text-xs text-text-muted">
                    {intl.formatMessage({ id: metrics[metric].short })}
                  </span>
                  <span
                    role="img"
                    className={cn(
                      'font-display text-3xl leading-none tabular-nums',
                      !ranked && 'text-text-muted',
                    )}
                    aria-label={intl.formatMessage(
                      { id: 'attribute.list.score' },
                      {
                        column: intl.formatMessage({ id: metrics[metric].label }),
                        value: formatValue(metrics[metric], value),
                      },
                    )}
                  >
                    {formatValue(metrics[metric], value)}
                  </span>
                  {ranked || value === null ? null : (
                    <span className="text-xs text-text-muted">
                      <FormattedMessage id="stats.list.fewGames" />
                    </span>
                  )}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
