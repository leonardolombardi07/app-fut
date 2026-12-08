import { ClockTime, courtPlayedOn, courtTeamSize, type Venue } from '@repo/domain'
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
import { SlotDurationField, SlotSizeFields } from '../../-shared/slot-fields'
import { placed, type DayDraft } from './draft'

/** At most this many usual days (`UsualSlots`). */
export const maxDays = 14

/**
 * One day, filled in where it stands: a first group is one day, and a sheet
 * per day would be taps for nothing. `full` adds what a quick start skips:
 * the length and the team size.
 */
export function DayFields({
  day,
  venues,
  full,
  showError,
  disabled,
  onChange,
  onNewVenue,
}: {
  day: DayDraft
  /** Every venue in the app: a day may be at any of them. */
  venues: readonly Venue[]
  full: boolean
  showError: boolean
  disabled: boolean
  onChange: (day: DayDraft) => void
  onNewVenue: () => void
}) {
  const intl = useIntl()
  const badTime = !ClockTime.safeParse(day.startTime).success
  /* The format and the team size are the court's: the one named, else the venue's first. */
  const court = courtPlayedOn([day], venues)

  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <PlaceSelect
          required
          venues={venues}
          value={
            day.courtId === undefined
              ? { venueId: day.venueId }
              : { venueId: day.venueId, courtId: day.courtId }
          }
          onValueChange={(place) => {
            onChange(placed(day, place))
          }}
        />
        <button
          type="button"
          disabled={disabled}
          className="min-h-11 self-start text-sm font-semibold text-action underline-offset-4 hover:underline disabled:opacity-50 md:min-h-9"
          data-testid="group-day-new-venue"
          onClick={onNewVenue}
        >
          <FormattedMessage id="group.slot.newVenue" />
        </button>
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
                onChange({ ...day, weekday })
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
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
        <TextField
          label={intl.formatMessage({ id: 'group.slot.time' })}
          required
          type="time"
          value={day.startTime}
          disabled={disabled}
          data-testid="group-day-time"
          onChange={(event) => {
            onChange({ ...day, startTime: event.target.value })
          }}
          {...(showError && badTime
            ? { error: intl.formatMessage({ id: 'newGroup.days.time.error' }) }
            : {})}
        />
        {full ? (
          <SlotDurationField
            minutes={day.durationMinutes}
            disabled={disabled}
            testId="group-day-duration"
            onChange={(durationMinutes) => {
              onChange({ ...day, durationMinutes })
            }}
          />
        ) : null}
      </div>
      {full ? (
        <div className="flex flex-col gap-3">
          <SlotSizeFields
            playersPerTeam={day.playersPerTeam}
            courtSize={court === undefined ? undefined : courtTeamSize(court)}
            disabled={disabled}
            testId="group-day-size"
            onChange={(playersPerTeam) => {
              onChange(placed(day, day, playersPerTeam))
            }}
          />
        </div>
      ) : null}
    </div>
  )
}

/** Every usual day, the main one first, each in its own card. */
export function DaysList({
  days,
  venues,
  showError,
  disabled,
  onChange,
  onAdd,
  onNewVenue,
}: {
  days: readonly DayDraft[]
  venues: readonly Venue[]
  showError: boolean
  disabled: boolean
  onChange: (days: DayDraft[]) => void
  onAdd: () => void
  onNewVenue: (day: DayDraft) => void
}) {
  const intl = useIntl()

  return (
    <>
      <ul className="flex flex-col gap-3" data-testid="group-days">
        {days.map((day, index) => {
          const when = intl.formatMessage(
            { id: 'group.slot.when' },
            {
              weekday: intl.formatMessage({ id: `weekday.${day.weekday}` }),
              time: day.startTime,
            },
          )
          return (
            <li
              key={day.id}
              className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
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
              <DayFields
                day={day}
                venues={venues}
                full
                showError={showError}
                disabled={disabled}
                onChange={(next) => {
                  onChange(days.map((other) => (other.id === next.id ? next : other)))
                }}
                onNewVenue={() => {
                  onNewVenue(day)
                }}
              />
            </li>
          )
        })}
      </ul>
      <Button
        variant="secondary"
        className="self-start"
        disabled={disabled || days.length >= maxDays}
        data-testid="group-day-add"
        onClick={onAdd}
      >
        <Plus aria-hidden="true" className="size-4" />
        <FormattedMessage id="newGroup.days.add" />
      </Button>
    </>
  )
}
