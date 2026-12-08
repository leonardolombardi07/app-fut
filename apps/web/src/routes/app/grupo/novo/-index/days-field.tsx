import { ClockTime, courtPlayedOn, type Venue } from '@repo/domain'
import { Plus, Trash2 } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { RequiredMark, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { dot } from '@/lib/punctuation'
import { weekdays } from '@/lib/weekday'
import { CourtSummary } from '../../../-shared/places/court-format'
import { PlaceSelect } from '../../../-shared/place-select'
import { Section } from '../../../-shared/screen'
import { type DayDraft } from './draft'

/**
 * Filled in where they stand: a first group is one day, and a sheet per day
 * would be taps for nothing. The first is the main one.
 */
export function DaysField({
  places,
  days,
  showError,
  disabled,
  onChange,
  onAdd,
}: {
  /** The group's places: the only ones a day may choose. */
  places: readonly Venue[]
  days: readonly DayDraft[]
  showError: boolean
  disabled: boolean
  onChange: (days: DayDraft[]) => void
  onAdd: () => void
}) {
  const intl = useIntl()

  function replace(next: DayDraft): void {
    onChange(days.map((day) => (day.id === next.id ? next : day)))
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'newGroup.days' })}
      help={intl.formatMessage({ id: 'newGroup.days.help' })}
    >
      {places.length === 0 ? (
        <p className="text-sm text-text-muted" data-testid="group-days-empty">
          <FormattedMessage id="newGroup.days.empty" />
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2" data-testid="group-days">
            {days.map((day, index) => {
              const when = intl.formatMessage(
                { id: 'group.slot.when' },
                {
                  weekday: intl.formatMessage({ id: `weekday.${day.weekday}` }),
                  time: day.startTime,
                },
              )
              const badTime = !ClockTime.safeParse(day.startTime).success
              /* The format and the team size are the court's: the one named, else the place's first. */
              const court = courtPlayedOn([day], places)
              return (
                <li
                  key={day.id}
                  className="@container flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
                  data-testid="group-day"
                >
                  <div className="flex min-h-11 items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-semibold">{when}</p>
                    {days.length === 1 ? null : index === 0 ? (
                      <Badge tone="positive">
                        <FormattedMessage id="group.slot.main" />
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 pointer-coarse:min-h-11"
                        disabled={disabled}
                        data-testid="group-day-main"
                        onClick={() => {
                          onChange([day, ...days.filter((other) => other.id !== day.id)])
                        }}
                      >
                        <FormattedMessage id="group.slot.makeMain" />
                      </Button>
                    )}
                    {days.length === 1 ? null : (
                      <IconButton
                        label={intl.formatMessage({ id: 'newGroup.days.remove' }, { day: when })}
                        className="-mr-2"
                        disabled={disabled}
                        data-testid="group-day-remove"
                        onClick={() => {
                          onChange(days.filter((other) => other.id !== day.id))
                        }}
                      >
                        <Trash2 aria-hidden="true" className="size-5" />
                      </IconButton>
                    )}
                  </div>
                  <fieldset className="flex min-w-0 flex-col" disabled={disabled}>
                    <legend className="mb-2 text-sm font-semibold">
                      <FormattedMessage id="group.slot.weekday" />
                      <RequiredMark />
                    </legend>
                    {/* Seven across where they fit at a thumb's width; two rows on a narrow phone. */}
                    <div className="grid grid-cols-4 gap-2 @sm:grid-cols-7">
                      {weekdays.map((weekday) => (
                        <Chip
                          key={weekday}
                          active={day.weekday === weekday}
                          className="px-0"
                          data-testid={`group-day-weekday-${String(weekday)}`}
                          onClick={() => {
                            replace({ ...day, weekday })
                          }}
                        >
                          <span aria-hidden="true">
                            <FormattedMessage id={`weekday.short.${weekday}`} />
                          </span>
                          <span className="sr-only">
                            <FormattedMessage id={`weekday.${weekday}`} />
                          </span>
                        </Chip>
                      ))}
                    </div>
                  </fieldset>
                  <div className="grid grid-cols-1 gap-3 @sm:grid-cols-3">
                    <TextField
                      label={intl.formatMessage({ id: 'group.slot.time' })}
                      required
                      type="time"
                      value={day.startTime}
                      disabled={disabled}
                      data-testid="group-day-time"
                      onChange={(event) => {
                        replace({ ...day, startTime: event.target.value })
                      }}
                      {...(showError && badTime
                        ? { error: intl.formatMessage({ id: 'newGroup.days.time.error' }) }
                        : {})}
                    />
                    <div className="@sm:col-span-3">
                      <PlaceSelect
                        required
                        venues={places}
                        value={
                          day.courtId === undefined
                            ? { venueId: day.venueId }
                            : { venueId: day.venueId, courtId: day.courtId }
                        }
                        onValueChange={(place) => {
                          replace({
                            id: day.id,
                            weekday: day.weekday,
                            startTime: day.startTime,
                            venueId: place.venueId,
                            ...(place.courtId === undefined ? {} : { courtId: place.courtId }),
                          })
                        }}
                      />
                    </div>
                  </div>
                  {court === undefined ? null : (
                    <p
                      className="flex flex-wrap items-center gap-x-1 text-sm text-text-muted"
                      data-testid="group-day-court"
                    >
                      <span>
                        {court.name}
                        {dot}
                      </span>
                      <CourtSummary court={court} />
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          <Button
            variant="secondary"
            className="self-start"
            disabled={disabled || days.length >= 14}
            data-testid="group-day-add"
            onClick={onAdd}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="newGroup.days.add" />
          </Button>
        </>
      )}
    </Section>
  )
}
