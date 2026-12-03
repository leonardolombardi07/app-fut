import { CourtRate, parseCentavos, type CourtId, type RateId, type Venue } from '@repo/domain'
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { RequiredMark, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { newRateId, removeCourtRate, setCourtRate } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday, weekdays } from '@/lib/weekday'
import { Section } from '../../../../-shared/screen'

/** Centavos as they are typed: "150,00". */
function moneyText(amount: number): string {
  return `${String(Math.floor(amount / 100))},${String(amount % 100).padStart(2, '0')}`
}

type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'rate'; id: RateId }

/** Monday first, as a price list is read: the week, then the weekend. */
const order = [1, 2, 3, 4, 5, 6, 0] as const

/**
 * The price list: what an hour costs, by weekday and time, for every court or
 * for one. Anyone signed in reads it; whoever may edit the venue changes it.
 * It prices what is asked for from now on: a booking keeps the price it had.
 */
export function Rates({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const format = useFormat()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const open =
    editing.kind === 'rate' ? venue.rates.find((rate) => rate.id === editing.id) : undefined

  /** "Seg a Sex" for days in a row, as a price list says it; else each day. */
  function days(rate: CourtRate): string {
    const listed = order.filter((day) => rate.weekdays.includes(day))
    const names = listed.map((day) => intl.formatMessage({ id: `weekday.short.${asWeekday(day)}` }))
    const first = listed[0]
    const start = first === undefined ? -1 : order.indexOf(first)
    const inARow = listed.every((day, index) => order[start + index] === day)
    const [from, until] = [names[0], names.at(-1)]
    if (inARow && listed.length > 2 && from !== undefined && until !== undefined) {
      return intl.formatMessage({ id: 'venue.rate.days' }, { from, until })
    }
    return intl.formatList(names, { type: 'unit', style: 'narrow' })
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.rates' })}
      action={
        editable ? (
          <Button
            variant="ghost"
            size="sm"
            data-testid="rate-add"
            onClick={() => {
              setEditing({ kind: 'new' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="venue.rate.add" />
          </Button>
        ) : null
      }
    >
      {venue.rates.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.rates.unknown" />
        </p>
      ) : (
        <Card className="py-1">
          <ul className="divide-y divide-border" data-testid="venue-rates">
            {venue.rates.map((rate) => {
              const court = venue.courts.find((row) => row.id === rate.courtId)
              const body = (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {days(rate)}
                      {dot}
                      <FormattedMessage
                        id="venue.hours.span"
                        values={{ opens: rate.from, closes: rate.until }}
                      />
                    </p>
                    <p className="truncate text-sm text-text-muted">
                      {court?.name ?? <FormattedMessage id="venue.rate.allCourts" />}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">
                    <FormattedMessage
                      id="venue.rate.hourly"
                      values={{ price: format.money(rate.hourly) }}
                    />
                  </p>
                </>
              )
              return (
                <li key={rate.id}>
                  {editable ? (
                    <button
                      type="button"
                      className="-mx-2 flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-muted"
                      data-testid="rate-edit"
                      onClick={() => {
                        setEditing({ kind: 'rate', id: rate.id })
                      }}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex min-h-14 items-center gap-3 py-2">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {venue.rates.length > 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.rates.hint" />
        </p>
      ) : null}
      {editing.kind === 'closed' || (editing.kind === 'rate' && open === undefined) ? null : (
        <RateSheet
          key={open?.id ?? 'new'}
          venue={venue}
          rate={open}
          onClose={() => {
            setEditing({ kind: 'closed' })
          }}
        />
      )}
    </Section>
  )
}

type Draft = {
  court: CourtId | 'all'
  weekdays: readonly number[]
  from: string
  until: string
  price: string
}

/** One line of the price list. A form: a price half typed must never be the price. */
function RateSheet({
  venue,
  rate,
  onClose,
}: {
  venue: Venue
  rate: CourtRate | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [sending, setSending] = useState(false)
  const [tried, setTried] = useState(false)
  const [draft, setDraft] = useState<Draft>({
    court: rate?.courtId ?? 'all',
    weekdays: rate?.weekdays ?? [1, 2, 3, 4, 5],
    from: rate?.from ?? '18:00',
    until: rate?.until ?? '23:00',
    price: rate ? moneyText(rate.hourly) : '',
  })
  const hourly = parseCentavos(draft.price)
  const parsed = CourtRate.safeParse({
    id: rate?.id ?? newRateId(),
    ...(draft.court === 'all' ? {} : { courtId: draft.court }),
    weekdays: weekdays.filter((day) => draft.weekdays.includes(day)),
    from: draft.from,
    until: draft.until,
    hourly,
  })

  function finish(command: Promise<boolean>): void {
    setSending(true)
    void command.then((applied) => {
      setSending(false)
      if (applied) onClose()
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: rate ? 'venue.rate.edit' : 'venue.rate.add' })}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {rate ? (
            <Button
              type="button"
              variant="danger"
              disabled={sending}
              data-testid="rate-remove"
              onClick={() => {
                finish(removeCourtRate({ venueId: venue.id, rateId: rate.id }))
              }}
            >
              <FormattedMessage id="venue.rate.remove" />
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form={formId} disabled={sending} data-testid="rate-submit">
            <FormattedMessage id={rate ? 'venue.rate.save' : 'venue.court.addSubmit'} />
          </Button>
        </div>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (!parsed.success) return
          finish(setCourtRate({ venueId: venue.id, rate: parsed.data }))
        }}
      >
        <Combobox<CourtId | 'all'>
          label={intl.formatMessage({ id: 'venue.book.court' })}
          required
          value={draft.court}
          options={[
            { value: 'all', label: intl.formatMessage({ id: 'venue.rate.allCourts' }) },
            ...venue.courts.map((court) => ({ value: court.id, label: court.name })),
          ]}
          onValueChange={(court) => {
            setDraft({ ...draft, court })
          }}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">
            <FormattedMessage id="venue.rate.weekdays" />
            <RequiredMark />
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {order.map((day) => {
              const on = draft.weekdays.includes(day)
              return (
                <Chip
                  key={day}
                  active={on}
                  aria-pressed={on}
                  data-testid={`rate-day-${String(day)}`}
                  onClick={() => {
                    setDraft({
                      ...draft,
                      weekdays: on
                        ? draft.weekdays.filter((each) => each !== day)
                        : [...draft.weekdays, day],
                    })
                  }}
                >
                  <FormattedMessage id={`weekday.short.${asWeekday(day)}`} />
                </Chip>
              )
            })}
          </div>
          {tried && draft.weekdays.length === 0 ? (
            <p role="alert" className="text-sm text-danger">
              <FormattedMessage id="venue.rate.weekdays.error" />
            </p>
          ) : null}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={intl.formatMessage({ id: 'venue.book.from' })}
            type="time"
            step={1800}
            required
            value={draft.from}
            onChange={(event) => {
              setDraft({ ...draft, from: event.target.value })
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'venue.book.until' })}
            type="time"
            step={1800}
            required
            value={draft.until}
            onChange={(event) => {
              setDraft({ ...draft, until: event.target.value })
            }}
          />
        </div>
        <TextField
          label={intl.formatMessage({ id: 'venue.rate.price' })}
          required
          inputMode="decimal"
          placeholder="0,00"
          value={draft.price}
          data-testid="rate-price"
          onChange={(event) => {
            setDraft({ ...draft, price: event.target.value })
          }}
          {...(tried && hourly === undefined
            ? { error: intl.formatMessage({ id: 'create.session.cost.error' }) }
            : {})}
        />
      </form>
    </Sheet>
  )
}
