import {
  ClockTime,
  calendarDay,
  openingOn,
  type OpeningHours,
  type OpeningSpan,
  type Venue,
} from '@repo/domain'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { editVenue, setVenueTimeZone, useNow } from '@/lib/data'
import { type Weekday } from '@/lib/weekday'
import { Section } from '../../../-shared/screen'
import { useZoneName, useZoneOptions } from '../../../-shared/time-zones'

/* Read Monday first, as a week of games is planned. */
const week: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0]

/** In the venue's own time zone. */
function todayAt(venue: Pick<Venue, 'timeZone'>, at: string): number {
  return new Date(`${calendarDay(Date.parse(at), venue.timeZone)}T12:00:00Z`).getUTCDay()
}

/** An empty list is "not known", never "closed every day". */
export function Hours({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  const today = todayAt(venue, useNow())
  const known = venue.hours.length > 0

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.hours' })}
      action={
        editable ? (
          <IconButton
            label={intl.formatMessage({ id: 'venue.hours.edit' })}
            data-testid="hours-edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            <Pencil aria-hidden="true" className="size-5" />
          </IconButton>
        ) : null
      }
    >
      <Card className="py-1" data-testid="venue-hours">
        {known ? (
          <ul className="divide-y divide-border">
            {week.map((day) => {
              const span = openingOn(venue.hours, day)
              return (
                <li
                  key={day}
                  className={cn(
                    'flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm',
                    day === today && 'font-semibold',
                  )}
                  {...(day === today ? { 'aria-current': 'date' as const } : {})}
                >
                  <span>
                    <FormattedMessage id={`weekday.${day}`} />
                  </span>
                  <span className={cn('tabular-nums', span === undefined && 'text-text-muted')}>
                    {span === undefined ? (
                      <FormattedMessage id="venue.hours.closed" />
                    ) : (
                      <FormattedMessage
                        id="venue.hours.span"
                        values={{ opens: span.opens, closes: span.closes }}
                      />
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="py-2 text-sm text-text-muted">
            <FormattedMessage id="venue.hours.unknown" />
          </p>
        )}
      </Card>
      <Clock venue={venue} editable={editable} />
      {editing ? (
        <HoursSheet
          venue={venue}
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </Section>
  )
}

/** The clock the hours, prices, agenda and bookings are read on. Saved as it is picked. */
function Clock({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const nameOf = useZoneName()
  const zone = venue.timeZone
  const zoneOptions = useZoneOptions(zone)
  const label = intl.formatMessage({ id: 'venue.timeZone' })
  const help = intl.formatMessage({ id: 'venue.timeZone.help' })

  return (
    <Card className="flex flex-col gap-1" data-testid="venue-time-zone">
      {editable ? (
        <Combobox
          label={label}
          help={help}
          value={zone}
          options={zoneOptions}
          data-testid="venue-time-zone-field"
          onValueChange={(timeZone) => {
            if (timeZone !== zone) void setVenueTimeZone({ venueId: venue.id, timeZone })
          }}
        />
      ) : (
        <>
          <span className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{label}</span>
            <FieldHelp label={label} help={help} />
          </span>
          <span className="text-sm">{nameOf(zone)}</span>
        </>
      )}
    </Card>
  )
}

/** Each day is saved as it changes. A new open day starts from the last one set. */
function HoursSheet({ venue, onClose }: { venue: Venue; onClose: () => void }) {
  const intl = useIntl()

  function save(hours: OpeningHours): void {
    void editVenue({ venueId: venue.id, hours })
  }

  function setDay(day: Weekday, span: OpeningSpan | undefined): void {
    const others = venue.hours.filter((each) => each.weekday !== day)
    save(span === undefined ? others : [...others, span])
  }

  const template: Omit<OpeningSpan, 'weekday'> = venue.hours.at(-1) ?? {
    opens: '18:00',
    closes: '23:00',
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'venue.hours.edit' })}
      help={intl.formatMessage({ id: 'venue.hours.hint' })}
    >
      <ul className="flex flex-col divide-y divide-border">
        {week.map((day) => {
          const span = openingOn(venue.hours, day)
          return (
            <li key={day} className="flex flex-col gap-2 py-2">
              <Switch
                label={intl.formatMessage({ id: `weekday.${day}` })}
                checked={span !== undefined}
                onCheckedChange={(open) => {
                  setDay(day, open ? { ...template, weekday: day } : undefined)
                }}
              />
              {span === undefined ? null : (
                <div className="grid grid-cols-2 gap-3">
                  <TimeField
                    label={intl.formatMessage({ id: 'venue.hours.opens' })}
                    value={span.opens}
                    onChange={(opens) => {
                      setDay(day, { ...span, opens })
                    }}
                  />
                  <TimeField
                    label={intl.formatMessage({ id: 'venue.hours.closes' })}
                    value={span.closes}
                    onChange={(closes) => {
                      setDay(day, { ...span, closes })
                    }}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

/** Saved on leaving the field: half typed is not a change. */
function TimeField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <TextField
      key={value}
      label={label}
      type="time"
      defaultValue={value}
      onBlur={(event) => {
        const parsed = ClockTime.safeParse(event.target.value)
        if (!parsed.success) {
          event.target.value = value
          return
        }
        if (parsed.data !== value) onChange(parsed.data)
      }}
    />
  )
}
