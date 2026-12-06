import { type MessageKey } from '@repo/i18n'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { useNow } from '@/lib/data'
import { localDay } from '@/lib/local-time'
import { quickRange, quickRanges, type Period, type QuickRange } from './period'

const quickLabel: Record<QuickRange, MessageKey> = {
  thisMonth: 'stats.period.thisMonth',
  lastMonth: 'stats.period.lastMonth',
  last30: 'stats.period.last30',
  last90: 'stats.period.last90',
}

/**
 * Any stretch of days: a quick range in one tap, or two dates. Applied with
 * a button, since a range is two values and the half-typed one means nothing.
 */
export function PeriodSheet({
  open,
  onOpenChange,
  current,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current: Period
  onApply: (period: Period) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      phone="full"
      title={intl.formatMessage({ id: 'stats.period.custom.title' })}
      description={intl.formatMessage({ id: 'stats.period.custom.hint' })}
    >
      {/* Mounted when opened, so it starts from the period on screen. */}
      {open ? (
        <Form
          current={current}
          onApply={onApply}
          onCancel={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function Form({
  current,
  onApply,
  onCancel,
}: {
  current: Period
  onApply: (period: Period) => void
  onCancel: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const today = new Date(useNow())
  const todayKey = localDay(today)
  const start = current.kind === 'range' ? current : quickRange('last30', today)
  const [from, setFrom] = useState(start.kind === 'range' ? start.from : todayKey)
  const [to, setTo] = useState(start.kind === 'range' ? start.to : todayKey)
  const backwards = from !== '' && to !== '' && from > to
  const complete = from !== '' && to !== ''

  return (
    <form
      id={formId}
      className="flex flex-col gap-4"
      data-testid="stats-period-sheet"
      onSubmit={(event) => {
        event.preventDefault()
        if (!complete || backwards) return
        onApply({ kind: 'range', from, to })
      }}
    >
      <div className="flex flex-wrap gap-2">
        {quickRanges.map((range) => (
          <button
            key={range}
            type="button"
            data-testid={`stats-period-quick-${range}`}
            className={chipClass(false)}
            onClick={() => {
              onApply(quickRange(range, today))
            }}
          >
            {intl.formatMessage({ id: quickLabel[range] })}
          </button>
        ))}
      </div>
      {/* Two native date boxes pair up by the sheet's width, not the window's. */}
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'stats.period.from' })}
            value={from}
            max={todayKey}
            data-testid="stats-period-from"
            onChange={(event) => {
              setFrom(event.target.value)
            }}
          />
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'stats.period.to' })}
            value={to}
            max={todayKey}
            data-testid="stats-period-to"
            {...(backwards ? { error: intl.formatMessage({ id: 'stats.period.backwards' }) } : {})}
            onChange={(event) => {
              setTo(event.target.value)
            }}
          />
        </div>
      </div>
      <SheetFooter>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onCancel}>
            <FormattedMessage id="common.cancel" />
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={!complete || backwards}
            data-testid="stats-period-apply"
          >
            <FormattedMessage id="stats.period.apply" />
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}
