import { AttributeGroup, Line, Position, attributesIn, lineOf, type Billing } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { space } from '@/lib/punctuation'
import { rosterSectionTitle } from '../../roster-section'
import {
  details,
  newRange,
  noFilters,
  scoreColumnOf,
  toggled,
  type Filters,
  type ScoreColumnId,
  type Standing,
} from './filters'

export function standingTitle(standing: Standing): MessageKey {
  return standing === 'outside' ? 'roster.section.outside' : rosterSectionTitle[standing]
}

export function scoreLabel(id: ScoreColumnId): MessageKey {
  if (id === 'overall') return 'attribute.rating'
  if (id === 'general') return 'attribute.table.general'
  const group = AttributeGroup.safeParse(id)
  if (group.success) return `attribute.group.${group.data}`
  const detail = details.find(({ name }) => name === id)
  return detail ? `attribute.${detail.name}` : 'attribute.rating'
}

/** How many people each choice would show, given the other filters. */
export type Counts = {
  standing: ReadonlyMap<Standing, number>
  position: ReadonlyMap<Position, number>
  billing: ReadonlyMap<Billing, number>
}

export function Choices<Value extends string>({
  title,
  values,
  chosen,
  counts,
  labelOf,
  testId,
  onToggle,
}: {
  title: ReactNode
  values: readonly Value[]
  chosen: ReadonlySet<Value>
  counts: ReadonlyMap<Value, number>
  labelOf: (value: Value) => MessageKey
  testId: string
  onToggle: (value: Value) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <Chip
            key={value}
            active={chosen.has(value)}
            data-testid={`${testId}-${value}`}
            onClick={() => {
              onToggle(value)
            }}
          >
            <FormattedMessage id={labelOf(value)} />
            <span className="text-xs font-normal tabular-nums opacity-70">
              {space}
              {counts.get(value) ?? 0}
            </span>
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function FilterSheet(props: ComponentProps<typeof FilterSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <FilterSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Every filter in one place: who, position, payment and score ranges. They
 * apply as they change, so the count on the button below is always current.
 */
function FilterSheetContent({
  open,
  onOpenChange,
  filters,
  onChange,
  standings,
  billings,
  counts,
  shown,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: Filters
  onChange: (next: Filters) => void
  /** The standings and payments someone in the table has: no choice that finds nobody. */
  standings: readonly Standing[]
  billings: readonly Billing[]
  counts: Counts
  shown: number
}) {
  const intl = useIntl()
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
            data-testid="filters-clear"
            onClick={() => {
              onChange(noFilters)
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.clear" />
          </Button>
          <Button
            data-testid="filters-done"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.showCount" values={{ count: shown }} />
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6" data-testid="attribute-filters">
        {/* Who and payment are short: they share a column so the long position list does not push payment down. */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Choices
              title={<FormattedMessage id="attribute.table.who" />}
              values={standings}
              chosen={filters.standing}
              counts={counts.standing}
              labelOf={standingTitle}
              testId="filter-standing"
              onToggle={(value) => {
                onChange({ ...filters, standing: toggled(filters.standing, value) })
              }}
            />
            {billings.length > 1 ? (
              <Choices
                title={<FormattedMessage id="attribute.table.billing" />}
                values={billings}
                chosen={filters.billing}
                counts={counts.billing}
                labelOf={(value) => `billing.${value}`}
                testId="filter-billing"
                onToggle={(value) => {
                  onChange({ ...filters, billing: toggled(filters.billing, value) })
                }}
              />
            ) : null}
          </div>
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
                testId="filter-position"
                onToggle={(value) => {
                  onChange({ ...filters, position: toggled(filters.position, value) })
                }}
              />
            ))}
          </fieldset>
        </div>

        <fieldset ref={end} className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-semibold">
            <FormattedMessage id="attribute.table.scores" />
          </legend>
          {[...filters.scores].map(([id, range]) => {
            const column = intl.formatMessage({ id: scoreLabel(id) })
            function setRange(next: Partial<typeof range>) {
              const scores = new Map(filters.scores)
              scores.set(id, { ...range, ...next })
              onChange({ ...filters, scores })
            }
            return (
              <div
                key={id}
                className="rounded-xl border border-border p-3"
                data-testid={`range-${id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{column}</span>
                  <IconButton
                    label={intl.formatMessage({ id: 'attribute.table.range.remove' }, { column })}
                    data-testid={`range-remove-${id}`}
                    onClick={() => {
                      const scores = new Map(filters.scores)
                      scores.delete(id)
                      onChange({ ...filters, scores })
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                </div>
                <Slider
                  size="sm"
                  label={intl.formatMessage({ id: 'attribute.table.range.min' })}
                  value={range.min}
                  testId={`range-min-${id}`}
                  onValueChange={(min) => {
                    setRange({ min })
                  }}
                />
                <Slider
                  size="sm"
                  label={intl.formatMessage({ id: 'attribute.table.range.max' })}
                  value={range.max}
                  testId={`range-max-${id}`}
                  onValueChange={(max) => {
                    setRange({ max })
                  }}
                />
              </div>
            )
          })}
          <Combobox
            label={intl.formatMessage({ id: 'attribute.table.scores.add' })}
            value={undefined}
            placeholder={intl.formatMessage({ id: 'attribute.table.scores.pick' })}
            data-testid="range-add"
            options={[
              ...(filters.scores.has('overall')
                ? []
                : [{ value: 'overall', label: intl.formatMessage({ id: 'attribute.rating' }) }]),
              ...(filters.scores.has('general')
                ? []
                : [
                    {
                      value: 'general',
                      label: intl.formatMessage({ id: 'attribute.table.general' }),
                    },
                  ]),
              ...AttributeGroup.options.flatMap((group) =>
                [group, ...attributesIn(group).map(({ name }) => name)]
                  .filter((id) => !filters.scores.has(id))
                  .map((id) => ({
                    value: id,
                    label: intl.formatMessage({ id: scoreLabel(id) }),
                    group: intl.formatMessage({ id: `attribute.group.${group}` }),
                  })),
              ),
            ]}
            onValueChange={(value) => {
              const id = scoreColumnOf(value)
              if (id === undefined) return
              const scores = new Map(filters.scores)
              scores.set(id, newRange)
              onChange({ ...filters, scores })
              setPicks((count) => count + 1)
            }}
          />
        </fieldset>
      </div>
    </Sheet>
  )
}
