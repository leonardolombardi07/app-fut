import {
  ClockTime,
  SlotMinutes,
  courtPlayedOn,
  courtTeamSize,
  mainSlot,
  slotMinutes,
  type Group,
  type UsualSlot,
} from '@repo/domain'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { RequiredMark, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { newSlotId, setGroupSlot, useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { weekdays } from '@/lib/weekday'
import { PlaceSelect, type Place } from '../../../../-shared/place-select'
import { CourtSummary } from '../../../../-shared/places/court-format'
import { NewVenueSheet } from '../../../../-shared/places/new-venue-sheet'

type Draft = Omit<UsualSlot, 'id'>

/** Quarter hours from half an hour to five: a day's usual lengths. */
const lengths: readonly SlotMinutes[] = Array.from({ length: 19 }, (_, index) => 30 + index * 15)

function placeOf(draft: Draft): Place {
  return draft.courtId === undefined
    ? { venueId: draft.venueId }
    : { venueId: draft.venueId, courtId: draft.courtId }
}

/**
 * A day with its optional fields left out rather than stored as `undefined`:
 * a court, and the group's own team size.
 */
function dayOf(draft: Draft, place: Place, playersPerTeam: Draft['playersPerTeam']): Draft {
  return {
    weekday: draft.weekday,
    startTime: draft.startTime,
    ...(draft.durationMinutes === undefined ? {} : { durationMinutes: draft.durationMinutes }),
    venueId: place.venueId,
    ...(place.courtId === undefined ? {} : { courtId: place.courtId }),
    ...(playersPerTeam === undefined ? {} : { playersPerTeam }),
  }
}

/**
 * Changing a day that exists is live; adding one is a small form, since
 * nothing exists until it is sent.
 */
export function SlotSheet({
  group,
  slot,
  open,
  onOpenChange,
}: {
  group: Group
  /** Absent: a new day. */
  slot: UsualSlot | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formId = useId()
  const venues = useVenues()
  const main = mainSlot(group)
  /* A new day starts from the main one: often the same place, another weekday. */
  const [draft, setDraft] = useState<Draft>(() => ({
    weekday: main.weekday,
    startTime: main.startTime,
    durationMinutes: slotMinutes(main),
    venueId: main.venueId,
    ...(main.courtId === undefined ? {} : { courtId: main.courtId }),
  }))
  const [adding, setAdding] = useState(false)
  const [sending, setSending] = useState(false)
  const value: Draft = slot ?? draft
  const venue = venues.find((row) => row.id === value.venueId)
  /* The court the day is played on: the one named, else the venue's first. */
  const court = venue === undefined ? undefined : courtPlayedOn([value], [venue])
  const courtSize = court === undefined ? undefined : courtTeamSize(court)
  const minutes = slotMinutes(value)

  function change(next: Draft): void {
    if (slot === undefined) {
      setDraft(next)
      return
    }
    void setGroupSlot({ groupId: group.id, slot: { ...next, id: slot.id } })
  }

  /* The group's own number stays with another court: it is the group's choice, not the court's. */
  function placed(place: Place): Draft {
    return dayOf(value, place, value.playersPerTeam)
  }

  const lengthOptions = [...new Set([...lengths, minutes])]
    .sort((a, b) => a - b)
    .map((length) => ({ value: String(length), label: format.duration(length) }))

  return (
    <>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={open}
        onOpenChange={onOpenChange}
        title={intl.formatMessage({ id: slot ? 'group.slot.edit' : 'group.slot.add' })}
        help={intl.formatMessage({ id: 'group.slot.help' })}
        testId="slot-sheet"
        footer={
          <Button type="submit" form={formId} disabled={sending} data-testid="slot-submit">
            <FormattedMessage id={slot ? 'group.slot.done' : 'group.slot.addSubmit'} />
          </Button>
        }
      >
        <form
          noValidate
          id={formId}
          className="@container flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            if (slot !== undefined) {
              onOpenChange(false)
              return
            }
            setSending(true)
            void setGroupSlot({ groupId: group.id, slot: { ...draft, id: newSlotId() } }).then(
              (applied) => {
                setSending(false)
                if (applied) onOpenChange(false)
              },
            )
          }}
        >
          <section className="flex flex-col gap-4" aria-labelledby={`${formId}-when`}>
            <h3 id={`${formId}-when`} className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="group.slot.section.when" />
            </h3>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">
                <FormattedMessage id="group.slot.weekday" />
                <RequiredMark />
              </legend>
              <div className="flex flex-wrap gap-2">
                {weekdays.map((day) => (
                  <Chip
                    key={day}
                    active={value.weekday === day}
                    data-testid={`slot-weekday-${String(day)}`}
                    onClick={() => {
                      change({ ...value, weekday: day })
                    }}
                  >
                    <FormattedMessage id={`weekday.${day}`} />
                  </Chip>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
              <TextField
                /*
                 * A stored day remounts on an outside change, so the field shows what
                 * is stored. A new one keeps its field and follows the typing, so
                 * Enter sends what is in the box.
                 */
                key={slot ? value.startTime : 'new'}
                label={intl.formatMessage({ id: 'group.slot.time' })}
                required
                type="time"
                defaultValue={value.startTime}
                data-testid="slot-time"
                onChange={(event) => {
                  const next = event.target.value
                  if (slot === undefined && ClockTime.safeParse(next).success) {
                    setDraft({ ...draft, startTime: next })
                  }
                }}
                onBlur={(event) => {
                  const next = event.target.value
                  if (!ClockTime.safeParse(next).success) {
                    event.target.value = value.startTime
                    return
                  }
                  if (next !== value.startTime) change({ ...value, startTime: next })
                }}
              />
              <Combobox
                label={intl.formatMessage({ id: 'group.slot.duration' })}
                required
                value={String(minutes)}
                options={lengthOptions}
                data-testid="slot-duration"
                onValueChange={(next) => {
                  const length = SlotMinutes.safeParse(Number(next))
                  if (length.success) change({ ...value, durationMinutes: length.data })
                }}
              />
            </div>
          </section>

          <section
            className="flex flex-col gap-4 border-t border-border pt-5"
            aria-labelledby={`${formId}-where`}
          >
            <h3 id={`${formId}-where`} className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="group.slot.section.where" />
            </h3>
            <div className="flex flex-col gap-2">
              <PlaceSelect
                required
                venues={venues}
                value={placeOf(value)}
                courtHelp={intl.formatMessage({ id: 'group.slot.court.help' })}
                onValueChange={(place) => {
                  change(placed(place))
                }}
              />
              <button
                type="button"
                className="min-h-11 self-start text-sm font-semibold text-action underline-offset-4 hover:underline md:min-h-9"
                data-testid="slot-new-venue"
                onClick={() => {
                  setAdding(true)
                }}
              >
                <FormattedMessage id="group.slot.newVenue" />
              </button>
            </div>
            {court === undefined ? null : (
              /* The court's facts, read only: they belong to the venue, not to the group. */
              <div
                className="flex flex-col gap-1 rounded-xl bg-surface-muted px-4 py-3"
                data-testid="slot-court-facts"
              >
                <p className="text-sm font-semibold">
                  {value.courtId === undefined ? (
                    <FormattedMessage id="group.slot.court.first" values={{ court: court.name }} />
                  ) : (
                    <FormattedMessage id="group.slot.court.facts" values={{ court: court.name }} />
                  )}
                </p>
                <CourtSummary court={court} />
              </div>
            )}
          </section>

          <section
            className="flex flex-col gap-3 border-t border-border pt-5"
            aria-labelledby={`${formId}-size`}
          >
            <h3 id={`${formId}-size`} className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="group.slot.section.size" />
            </h3>
            <Switch
              label={intl.formatMessage({ id: 'group.slot.size.own' })}
              help={intl.formatMessage({ id: 'group.slot.size.help' })}
              checked={value.playersPerTeam !== undefined}
              onCheckedChange={(own) => {
                change(
                  own
                    ? { ...value, playersPerTeam: value.playersPerTeam ?? courtSize ?? 7 }
                    : dayOf(value, placeOf(value), undefined),
                )
              }}
            />
            {value.playersPerTeam === undefined ? (
              courtSize === undefined ? null : (
                <p className="text-sm text-text-muted" data-testid="slot-size-court">
                  <FormattedMessage id="group.slot.size.court" values={{ size: courtSize }} />
                </p>
              )
            ) : (
              <Stepper
                label={intl.formatMessage({ id: 'group.slot.size' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
                increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
                min={2}
                max={11}
                value={value.playersPerTeam}
                testId="slot-size"
                onValueChange={(playersPerTeam) => {
                  change({ ...value, playersPerTeam })
                }}
              />
            )}
          </section>
        </form>
      </Sheet>
      <NewVenueSheet
        open={adding}
        onOpenChange={setAdding}
        near={value.venueId}
        onCreated={(venueId, courtId) => {
          setAdding(false)
          change(placed({ venueId, courtId }))
        }}
      />
    </>
  )
}
