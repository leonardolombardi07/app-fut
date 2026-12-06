import { ExpenseCategory, type PlayerId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { CalendarRange, ChevronDown, Shapes, User, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { type Filters } from '../../../../-shared/ledger/filters'
import { categoryIcon, categoryLabel } from '../../../../-shared/ledger/model'
import { PartyAvatar } from '../../../../-shared/ledger/party-avatar'
import { type NameOf } from '../../../../-shared/ledger/parties'

type Period = 'always' | 'thisMonth' | 'lastMonth' | 'last3' | 'thisYear' | 'custom'
const periods: readonly Period[] = [
  'always',
  'thisMonth',
  'lastMonth',
  'last3',
  'thisYear',
  'custom',
]
const periodLabel: Record<Period, MessageKey> = {
  always: 'ledger.filter.period.always',
  thisMonth: 'ledger.filter.period.thisMonth',
  lastMonth: 'ledger.filter.period.lastMonth',
  last3: 'ledger.filter.period.last3',
  thisYear: 'ledger.filter.period.thisYear',
  custom: 'ledger.filter.period.custom',
}

/** "2026-11" moved by whole months. */
function shiftMonth(month: string, by: number): string {
  const [year = 0, index = 1] = month.split('-').map(Number)
  const total = year * 12 + (index - 1) + by
  return `${String(Math.floor(total / 12))}-${String((total % 12) + 1).padStart(2, '0')}`
}

function lastDay(month: string): string {
  const [year = 0, index = 1] = month.split('-').map(Number)
  /* Day 0 of the next month is the last of this one; UTC keeps it a calendar fact. */
  return `${month}-${String(new Date(Date.UTC(year, index, 0)).getUTCDate()).padStart(2, '0')}`
}

/** The days a preset covers, relative to today. */
function rangeOf(period: Period, today: string): { from?: string; to?: string } {
  const month = today.slice(0, 7)
  switch (period) {
    case 'always':
    case 'custom':
      return {}
    case 'thisMonth':
      return { from: `${month}-01`, to: lastDay(month) }
    case 'lastMonth': {
      const previous = shiftMonth(month, -1)
      return { from: `${previous}-01`, to: lastDay(previous) }
    }
    case 'last3':
      return { from: `${shiftMonth(month, -2)}-01`, to: lastDay(month) }
    case 'thisYear':
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` }
  }
}

function periodOf(filters: Filters, today: string): Period {
  if (filters.from === undefined && filters.to === undefined) return 'always'
  const match = periods.find((period) => {
    if (period === 'always' || period === 'custom') return false
    const range = rangeOf(period, today)
    return range.from === filters.from && range.to === filters.to
  })
  return match ?? 'custom'
}

/** A filter as a compact button that opens its choices; filled in when it narrows the view. */
function Trigger({
  icon,
  label,
  active,
  testId,
  ...props
}: {
  icon: ReactNode
  label: string
  active: boolean
  testId: string
} & Record<string, unknown>) {
  return (
    <button
      type="button"
      data-testid={testId}
      className={cn(
        'inline-flex min-h-11 max-w-60 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap md:min-h-9',
        active
          ? 'border-action bg-action text-on-action'
          : 'border-border text-text hover:bg-surface-muted',
      )}
      {...props}
    >
      <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
        {icon}
      </span>
      {/* A long name or a custom range ellipsizes inside its chip, never letter by letter. */}
      <span className="min-w-0 truncate">{label}</span>
      <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
    </button>
  )
}

/**
 * The filters, on top of the list where they are seen: a period, a person and
 * a category, each one tap away. What is chosen stays visible on its button.
 */
export function FilterBar({
  filters,
  onChange,
  today,
  people,
  nameOf,
}: {
  filters: Filters
  onChange: (next: Filters) => void
  today: string
  /** Who can be picked. Empty hides the choice. */
  people: readonly PlayerId[]
  nameOf: NameOf
}) {
  const intl = useIntl()
  const players = usePlayers()
  const format = useFormat()
  const period = periodOf(filters, today)
  const [custom, setCustom] = useState(period === 'custom')

  function set(patch: Partial<Filters>) {
    onChange({ ...filters, ...patch })
  }
  function day(value: string): string {
    return format.date(`${value}T12:00:00Z`)
  }

  const periodText =
    period === 'custom' && (filters.from !== undefined || filters.to !== undefined)
      ? filters.from !== undefined && filters.to !== undefined
        ? intl.formatMessage(
            { id: 'ledger.filter.range' },
            { from: day(filters.from), to: day(filters.to) },
          )
        : filters.from !== undefined
          ? intl.formatMessage({ id: 'ledger.filter.since' }, { from: day(filters.from) })
          : intl.formatMessage({ id: 'ledger.filter.until' }, { to: day(filters.to ?? today) })
      : intl.formatMessage({ id: periodLabel[period] })
  const refined =
    period !== 'always' || filters.person !== undefined || filters.category !== undefined

  return (
    <div className="flex flex-col gap-3" data-testid="ledger-filter-bar">
      {/*
       * On a phone the chips scroll sideways in a strip of their own, edge to
       * edge; where the caixa is wide (a pane beside it narrows it) they sit in one
       * wrapping row.
       */}
      <div className="@container/filters">
        <div className="scroll-strip -mx-4 flex items-center gap-2 overflow-x-auto px-4 @2xl/filters:mx-0 @2xl/filters:flex-wrap @2xl/filters:overflow-visible @2xl/filters:px-0">
          <ComboboxMenu
            label={intl.formatMessage({ id: 'ledger.filter.period' })}
            testId="filter-period"
            value={custom ? 'custom' : period}
            options={periods.map((each) => ({
              value: each,
              label: intl.formatMessage({ id: periodLabel[each] }),
            }))}
            onValueChange={(next) => {
              setCustom(next === 'custom')
              if (next !== 'custom') {
                const range = rangeOf(next, today)
                set({ from: range.from, to: range.to })
              }
            }}
            trigger={
              <Trigger
                icon={<CalendarRange className="size-4" />}
                label={periodText}
                active={period !== 'always'}
                testId="filter-period"
              />
            }
          />

          {people.length === 0 ? null : (
            <ComboboxMenu
              label={intl.formatMessage({ id: 'ledger.filter.person' })}
              testId="filter-person"
              value={filters.person ?? ''}
              options={[
                { value: '', label: intl.formatMessage({ id: 'ledger.filter.anyone' }) },
                ...people.map((id) => ({
                  value: id,
                  label: nameOf(id, { you: false }),
                  media: <PartyAvatar party={id} players={players} />,
                })),
              ]}
              onValueChange={(next) => {
                set({ person: people.find((id) => id === next) })
              }}
              trigger={
                <Trigger
                  icon={<User className="size-4" />}
                  label={
                    filters.person === undefined
                      ? intl.formatMessage({ id: 'ledger.filter.person' })
                      : nameOf(filters.person, { you: false })
                  }
                  active={filters.person !== undefined}
                  testId="filter-person"
                />
              }
            />
          )}

          <ComboboxMenu
            label={intl.formatMessage({ id: 'ledger.filter.category' })}
            testId="filter-category"
            value={filters.category ?? ''}
            options={[
              { value: '', label: intl.formatMessage({ id: 'ledger.filter.anyCategory' }) },
              ...ExpenseCategory.options.map((category) => {
                const Icon = categoryIcon[category]
                return {
                  value: category,
                  label: intl.formatMessage({ id: categoryLabel[category] }),
                  icon: <Icon className="size-4" />,
                }
              }),
            ]}
            onValueChange={(next) => {
              set({ category: ExpenseCategory.options.find((each) => each === next) })
            }}
            trigger={
              <Trigger
                icon={<Shapes className="size-4" />}
                label={
                  filters.category === undefined
                    ? intl.formatMessage({ id: 'ledger.filter.category' })
                    : intl.formatMessage({ id: categoryLabel[filters.category] })
                }
                active={filters.category !== undefined}
                testId="filter-category"
              />
            }
          />

          {refined ? (
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 max-md:min-h-11"
              onClick={() => {
                setCustom(false)
                onChange({
                  ...filters,
                  from: undefined,
                  to: undefined,
                  person: undefined,
                  category: undefined,
                })
              }}
              data-testid="filter-clear"
            >
              <X aria-hidden="true" className="size-4" />
              <FormattedMessage id="ledger.filter.clear" />
            </Button>
          ) : null}
        </div>
      </div>

      {custom || period === 'custom' ? (
        /* Two native date boxes do not fit side by side on a phone: they pair up once there is room. */
        <div className="@container max-w-md">
          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'ledger.filter.from' })}
              type="date"
              value={filters.from ?? ''}
              onChange={(event) => {
                set({ from: event.target.value === '' ? undefined : event.target.value })
              }}
              data-testid="filter-from"
            />
            <TextField
              label={intl.formatMessage({ id: 'ledger.filter.to' })}
              type="date"
              value={filters.to ?? ''}
              onChange={(event) => {
                set({ to: event.target.value === '' ? undefined : event.target.value })
              }}
              data-testid="filter-to"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
