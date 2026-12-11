import { Line, Position, lineOf } from '@repo/domain'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Choices, standingTitle } from '../../skill/attribute-table/filter-sheet'
import { metricFamiliesFor, metrics, type MetricId } from '../metrics'
import { useMetricScope } from '../metric-scope'
import {
  metricOf,
  noFilters,
  toggled,
  type Filters,
  type MetricRange,
  type Standing,
} from './filters'

/** How many players each choice would show, given the other filters. */
export type Counts = {
  standing: ReadonlyMap<Standing, number>
  position: ReadonlyMap<Position, number>
}

/** A number typed in the metric's own unit; anything else leaves the range as it was. */
function parsed(text: string): number | undefined {
  const value = Number(text.replace(',', '.'))
  return text.trim() === '' || !Number.isFinite(value) ? undefined : value
}

/** Closed, it costs the screen nothing. */
export function FilterSheet(props: ComponentProps<typeof FilterSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <FilterSheetContent {...props} />
    </WhileOpen>
  )
}

/** They apply as they change, so the count on the button below is always current. */
function FilterSheetContent({
  open,
  onOpenChange,
  filters,
  onChange,
  standings,
  counts,
  shown,
  newRange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: Filters
  onChange: (next: Filters) => void
  /** No choice that finds nobody. */
  standings: readonly Standing[]
  counts: Counts
  shown: number
  newRange: (id: MetricId) => MetricRange
}) {
  const intl = useIntl()
  const scope = useMetricScope()
  const end = useRef<HTMLFieldSetElement>(null)
  /** Bumped on each pick: the new range lands above the picker, so the sheet follows it down. */
  const [picks, setPicks] = useState(0)
  useEffect(() => {
    if (picks === 0) return
    // After the picker's popup closes and hands focus back, or that would scroll last.
    const frame = requestAnimationFrame(() => {
      end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [picks])

  function setRange(id: MetricId, range: MetricRange) {
    const ranges = new Map(filters.ranges)
    ranges.set(id, range)
    onChange({ ...filters, ranges })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      phone="full"
      title={intl.formatMessage({ id: 'attribute.table.filters' })}
      size="wide"
      footer={
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <Button
            variant="secondary"
            data-testid="stats-filters-clear"
            onClick={() => {
              onChange(noFilters)
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.clear" />
          </Button>
          <Button
            data-testid="stats-filters-done"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.showCount" values={{ count: shown }} />
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6" data-testid="stats-filters">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Choices
            title={<FormattedMessage id="attribute.table.who" />}
            values={standings}
            chosen={filters.standing}
            counts={counts.standing}
            labelOf={standingTitle}
            testId="stats-filter-standing"
            onToggle={(value) => {
              onChange({ ...filters, standing: toggled(filters.standing, value) })
            }}
          />
          {/* Thirteen positions read faster by line, each in pitch order. */}
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-semibold">
              <FormattedMessage id="attribute.table.position" />
            </legend>
            {Line.options.map((line) => (
              <Choices
                key={line}
                title={
                  <span className="text-xs font-semibold text-text-muted">
                    <FormattedMessage id={`line.${line}`} />
                  </span>
                }
                values={Position.options.filter((position) => lineOf(position) === line)}
                chosen={filters.position}
                counts={counts.position}
                labelOf={(value) => `position.${value}`}
                testId="stats-filter-position"
                onToggle={(value) => {
                  onChange({ ...filters, position: toggled(filters.position, value) })
                }}
              />
            ))}
          </fieldset>
        </div>

        <fieldset ref={end} className="flex flex-col gap-3">
          {/* The "?" inside the legend: a fieldset's legend must be its first child. */}
          <legend className="mb-1 flex items-center gap-1 text-sm font-semibold">
            <FormattedMessage id="stats.table.ranges" />
            <FieldHelp
              label={intl.formatMessage({ id: 'stats.table.ranges' })}
              help={intl.formatMessage({ id: 'stats.table.ranges.hint' })}
            />
          </legend>
          {[...filters.ranges].map(([id, range]) => {
            const column = intl.formatMessage({ id: metrics[id].label })
            return (
              <div
                key={id}
                className="rounded-xl border border-border p-3"
                data-testid={`stats-range-${id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{column}</span>
                  <IconButton
                    label={intl.formatMessage({ id: 'attribute.table.range.remove' }, { column })}
                    data-testid={`stats-range-remove-${id}`}
                    onClick={() => {
                      const ranges = new Map(filters.ranges)
                      ranges.delete(id)
                      onChange({ ...filters, ranges })
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                </div>
                {/* Typed, not slid: a rate per game needs its decimals. */}
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label={intl.formatMessage({ id: 'attribute.table.range.min' })}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    defaultValue={String(range.min)}
                    data-testid={`stats-range-min-${id}`}
                    onChange={(event) => {
                      const min = parsed(event.target.value)
                      if (min !== undefined) setRange(id, { ...range, min })
                    }}
                  />
                  <TextField
                    label={intl.formatMessage({ id: 'attribute.table.range.max' })}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    defaultValue={String(range.max)}
                    data-testid={`stats-range-max-${id}`}
                    onChange={(event) => {
                      const max = parsed(event.target.value)
                      if (max !== undefined) setRange(id, { ...range, max })
                    }}
                  />
                </div>
              </div>
            )
          })}
          <Combobox
            label={intl.formatMessage({ id: 'stats.table.ranges.add' })}
            value={undefined}
            placeholder={intl.formatMessage({ id: 'stats.table.ranges.pick' })}
            data-testid="stats-range-add"
            options={metricFamiliesFor('table', scope).flatMap(({ group, ids }) =>
              ids
                .filter((id) => !filters.ranges.has(id))
                .map((id) => ({
                  value: id,
                  label: intl.formatMessage({ id: metrics[id].label }),
                  group: intl.formatMessage({ id: `stats.table.group.${group}` }),
                })),
            )}
            onValueChange={(value) => {
              const id = metricOf(value)
              if (id === undefined) return
              setRange(id, newRange(id))
              setPicks((count) => count + 1)
            }}
          />
        </fieldset>
      </div>
    </Sheet>
  )
}
