import { ClockTime, mainSlot, type Group, type UsualSlot } from '@repo/domain'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { RequiredMark, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { newSlotId, setGroupSlot, useVenues } from '@/lib/data'
import { weekdays } from '@/lib/weekday'
import { PlaceSelect, type Place } from '../../../../-shared/place-select'
import { NewVenueSheet } from '../../../../-shared/places/new-venue-sheet'

type Draft = Omit<UsualSlot, 'id'>

function placeOf(draft: Draft): Place {
  return draft.courtId === undefined
    ? { venueId: draft.venueId }
    : { venueId: draft.venueId, courtId: draft.courtId }
}

/**
 * One usual day. Changing a day that exists is live, like the group's other
 * settings; adding one is a small form, since nothing exists until it is sent.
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
  const formId = useId()
  const venues = useVenues()
  const main = mainSlot(group)
  const [draft, setDraft] = useState<Draft>(() => ({
    weekday: main.weekday,
    startTime: main.startTime,
    venueId: main.venueId,
  }))
  const [adding, setAdding] = useState(false)
  const [sending, setSending] = useState(false)
  const value: Draft = slot ?? draft

  function change(next: Draft): void {
    if (slot === undefined) {
      setDraft(next)
      return
    }
    void setGroupSlot({ groupId: group.id, slot: { ...next, id: slot.id } })
  }

  function withPlace(place: Place): Draft {
    return {
      weekday: value.weekday,
      startTime: value.startTime,
      venueId: place.venueId,
      ...(place.courtId === undefined ? {} : { courtId: place.courtId }),
    }
  }

  return (
    <>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={open}
        onOpenChange={onOpenChange}
        title={intl.formatMessage({ id: slot ? 'group.slot.edit' : 'group.slot.add' })}
        footer={
          <Button type="submit" form={formId} disabled={sending} data-testid="slot-submit">
            <FormattedMessage id={slot ? 'group.slot.done' : 'group.slot.addSubmit'} />
          </Button>
        }
      >
        <form
          noValidate
          id={formId}
          className="flex flex-col gap-5"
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
          <div className="flex flex-col gap-2">
            <PlaceSelect
              required
              venues={venues}
              value={placeOf(value)}
              onValueChange={(place) => {
                change(withPlace(place))
              }}
            />
            <button
              type="button"
              className="self-start text-sm font-semibold text-action underline-offset-4 hover:underline"
              data-testid="slot-new-venue"
              onClick={() => {
                setAdding(true)
              }}
            >
              <FormattedMessage id="group.slot.newVenue" />
            </button>
          </div>
        </form>
      </Sheet>
      <NewVenueSheet
        open={adding}
        onOpenChange={setAdding}
        near={value.venueId}
        onCreated={(venueId, courtId) => {
          setAdding(false)
          change(withPlace({ venueId, courtId }))
        }}
      />
    </>
  )
}
