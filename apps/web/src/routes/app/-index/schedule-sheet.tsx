import { type Group } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { createSession } from '@/lib/data'

/** `YYYY-MM-DDTHH:mm` in the browser's timezone, the value format of datetime-local. */
function toLocalInput(date: Date): string {
  function pad(value: number): string {
    return String(value).padStart(2, '0')
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The group's next usual day and time that has not passed yet. */
function nextUsualStart(group: Pick<Group, 'weekday' | 'startTime'>): Date {
  const [hours = 21, minutes = 0] = group.startTime.split(':').map(Number)
  const start = new Date()
  start.setHours(hours, minutes, 0, 0)
  let daysAhead = (group.weekday - start.getDay() + 7) % 7
  if (daysAhead === 0 && start.getTime() <= Date.now()) daysAhead = 7
  start.setDate(start.getDate() + daysAhead)
  return start
}

/** Schedule the next game: pre-filled with the group's usual day, time and size. */
export function ScheduleSheet({
  group,
  open,
  onOpenChange,
}: {
  group: Group
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const [when, setWhen] = useState(() => toLocalInput(nextUsualStart(group)))
  const [capacity, setCapacity] = useState(String(group.playersPerTeam * 2 + 2))
  const [showError, setShowError] = useState(false)

  const start = new Date(when)
  const places = Number(capacity)
  const valid =
    !Number.isNaN(start.getTime()) &&
    start.getTime() > Date.now() &&
    Number.isInteger(places) &&
    places >= 2

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'schedule.title' })}
      description={intl.formatMessage({ id: 'schedule.description' })}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          void createSession({
            groupId: group.id,
            venueId: group.venueId,
            startsAt: start.toISOString(),
            capacity: places,
            courtCost: 0,
          })
          setShowError(false)
          onOpenChange(false)
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'schedule.when' })}
          type="datetime-local"
          value={when}
          onChange={(event) => {
            setWhen(event.target.value)
          }}
          data-testid="schedule-when"
          {...(showError && !valid ? { error: intl.formatMessage({ id: 'schedule.error' }) } : {})}
        />
        <TextField
          label={intl.formatMessage({ id: 'schedule.capacity' })}
          hint={intl.formatMessage({ id: 'schedule.capacityHint' })}
          inputMode="numeric"
          value={capacity}
          onChange={(event) => {
            setCapacity(event.target.value)
          }}
          data-testid="schedule-capacity"
        />
        <Button type="submit" fullWidth data-testid="schedule-submit">
          <FormattedMessage id="schedule.submit" />
        </Button>
      </form>
    </Sheet>
  )
}
