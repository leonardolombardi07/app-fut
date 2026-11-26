import {
  SessionName,
  defaultTeamSize,
  type Group,
  type MatchLength,
  type Session,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { createSession, useSessions, useVenues } from '@/lib/data'
import { PlaceSelect, courtOf, type Place } from './place-select'
import { toLocalInput } from '@/lib/local-time'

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

/** The match length most recent sessions used, else ten minutes. */
function usualMinutes(sessions: readonly Session[]): MatchLength {
  const counts = new Map<MatchLength, number>()
  for (const session of [...sessions]
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .slice(0, 6)) {
    counts.set(session.matchMinutes, (counts.get(session.matchMinutes) ?? 0) + 1)
  }
  const [usual] = [...counts].sort((a, b) => b[1] - a[1])
  return usual === undefined ? 10 : usual[0]
}

/** Schedule the next session: pre-filled with the group's usual day, time and size. */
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
  const [name, setName] = useState('')
  const venues = useVenues()
  const sessions = useSessions(group.id)
  /* The usual place: the court last played on at the group's venue, else one of its format. */
  const [place, setPlace] = useState<Place>(() => {
    const last = [...sessions]
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
      .find((session) => session.venueId === group.venueId && session.courtId !== undefined)
    const venue = venues.find((row) => row.id === group.venueId)
    const courtId =
      last?.courtId ?? venue?.courts.find((court) => court.format === group.format)?.id
    return { venueId: group.venueId, ...(courtId === undefined ? {} : { courtId }) }
  })
  const [chosenSize, setChosenSize] = useState<number>()
  const size = chosenSize ?? defaultTeamSize(group, courtOf(venues, place))
  const [chosenCapacity, setCapacity] = useState<string>()
  /* Two reserves over two full teams, following the size until typed over. */
  const capacity = chosenCapacity ?? String(size * 2 + 2)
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
          const named = SessionName.safeParse(name)
          void createSession({
            groupId: group.id,
            ...(named.success ? { name: named.data } : {}),
            ...place,
            playersPerTeam: size,
            matchMinutes: usualMinutes(sessions),
            startsAt: start.toISOString(),
            capacity: places,
            courtCost: 0,
          })
          setShowError(false)
          setName('')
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
          label={intl.formatMessage({ id: 'schedule.name' })}
          hint={intl.formatMessage({ id: 'schedule.nameHint' })}
          value={name}
          maxLength={60}
          onChange={(event) => {
            setName(event.target.value)
          }}
          data-testid="schedule-name"
        />
        <PlaceSelect
          venues={venues}
          value={place}
          onValueChange={(next) => {
            setPlace(next)
            /* Another court, another usual size. */
            setChosenSize(undefined)
          }}
        />
        <Stepper
          label={intl.formatMessage({ id: 'rules.size' })}
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={size}
          testId="schedule-size"
          onValueChange={setChosenSize}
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
