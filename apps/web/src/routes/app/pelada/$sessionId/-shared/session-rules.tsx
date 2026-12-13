import { SessionName, type MatchLength, type Session, type VenueUse } from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Slider } from '@/components/ui/slider'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { TextField } from '@/components/ui/field'
import { coreSubject, daySubject, useNamedVenues } from '@/lib/data'
import { sizeApartWarning } from '../../../-shared/size-apart'

const fallbackMinutes = 10

/** How this day is played, as the settings' form holds it until it is saved. */
export type RulesDraft = {
  /** As typed; empty is no name. */
  name: string
  playersPerTeam: number
  matchMinutes: MatchLength
  /** `null` is no limit on places. */
  capacity: number | null
}

export function rulesOf(session: Session): RulesDraft {
  return {
    name: session.name ?? '',
    playersPerTeam: session.playersPerTeam,
    matchMinutes: session.matchMinutes,
    capacity: session.capacity ?? null,
  }
}

/** The name as it is saved: `null` when left empty or not a name. */
export function nameOf(draft: RulesDraft): string | null {
  const named = SessionName.safeParse(draft.name)
  return named.success ? named.data : null
}

/** A part of the settings' form: nothing is sent until it is saved. */
export function SessionRules({
  session,
  uses,
  value,
  onChange,
}: {
  session: Session
  /** The places the day is played at, as the settings show them: the warning compares with them. */
  uses: readonly VenueUse[]
  value: RulesDraft
  onChange: (next: RulesDraft) => void
}) {
  const intl = useIntl()
  const venues = useNamedVenues([daySubject(session.id), coreSubject(session.groupId)])
  const sizeWarning = sizeApartWarning(intl, value.playersPerTeam, uses, venues)
  /* Turning the clock back on brings back the length it had. */
  const [lastTimed, setLastTimed] = useState(
    value.matchMinutes ?? session.matchMinutes ?? fallbackMinutes,
  )

  return (
    <div className="flex flex-col gap-3 pb-2" data-testid="rules">
      <TextField
        label={intl.formatMessage({ id: 'schedule.name' })}
        help={intl.formatMessage({ id: 'schedule.nameHint' })}
        value={value.name}
        maxLength={60}
        data-testid="rules-name"
        onChange={(event) => {
          onChange({ ...value, name: event.target.value })
        }}
      />
      <Stepper
        label={intl.formatMessage({ id: 'rules.size.default' })}
        help={intl.formatMessage({ id: 'rules.size.help' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
        increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
        min={2}
        max={11}
        value={value.playersPerTeam}
        {...(sizeWarning === undefined ? {} : { warning: sizeWarning })}
        testId="rules-size"
        onValueChange={(playersPerTeam) => {
          onChange({ ...value, playersPerTeam })
        }}
      />
      <Switch
        label={intl.formatMessage({ id: 'rules.timed' })}
        help={intl.formatMessage({ id: 'rules.timed.help' })}
        checked={value.matchMinutes !== null}
        onCheckedChange={(timed) => {
          if (!timed && value.matchMinutes !== null) setLastTimed(value.matchMinutes)
          onChange({ ...value, matchMinutes: timed ? lastTimed : null })
        }}
      />
      {value.matchMinutes === null ? null : (
        <Slider
          label={intl.formatMessage({ id: 'rules.minutes.default' })}
          help={intl.formatMessage({ id: 'rules.minutes.help' })}
          required
          min={1}
          max={180}
          value={value.matchMinutes}
          testId="rules-minutes"
          onValueChange={(matchMinutes) => {
            onChange({ ...value, matchMinutes })
          }}
        />
      )}
      {/* Places stay a rule through the day and after it: a list set too short is corrected. */}
      <Places session={session} value={value} onChange={onChange} />
    </div>
  )
}

/** With the court's two full teams and two reserves when a limit is first turned on. */
function startingPlaces(value: RulesDraft): number {
  return value.playersPerTeam * 2 + 2
}

function Places({
  session,
  value,
  onChange,
}: {
  session: Session
  value: RulesDraft
  onChange: (next: RulesDraft) => void
}) {
  const intl = useIntl()
  const [lastLimit, setLastLimit] = useState(
    value.capacity ?? session.capacity ?? startingPlaces(value),
  )

  return (
    <section className="flex flex-col gap-1 border-t border-border pt-3">
      <Switch
        label={intl.formatMessage({ id: 'create.session.capacity.limited' })}
        help={intl.formatMessage({ id: 'rules.capacity.limited.help' })}
        checked={value.capacity !== null}
        onCheckedChange={(limited) => {
          if (!limited && value.capacity !== null) setLastLimit(value.capacity)
          onChange({ ...value, capacity: limited ? lastLimit : null })
        }}
      />
      {value.capacity === null ? null : (
        <Stepper
          label={intl.formatMessage({ id: 'schedule.capacity' })}
          help={intl.formatMessage({ id: 'rules.capacity.help' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'create.session.capacity.less' })}
          increaseLabel={intl.formatMessage({ id: 'create.session.capacity.more' })}
          min={2}
          max={99}
          value={value.capacity}
          testId="rules-capacity"
          onValueChange={(capacity) => {
            onChange({ ...value, capacity })
          }}
        />
      )}
    </section>
  )
}
