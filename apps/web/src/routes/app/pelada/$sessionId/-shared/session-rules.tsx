import { SessionName, type MatchLength, type Session } from '@repo/domain'
import { useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { TextField } from '@/components/ui/field'
import { renameSession, setSessionRules, updateSession } from '@/lib/data'
import { useSettled } from '../../../-shared/use-settled'

const fallbackMinutes = 10

/** How this day is played: its name, team size, match length and places. Applies as it is set. */
export function SessionRulesSheet({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'rules.title' })}
    >
      {open ? <Rules session={session} /> : null}
    </Sheet>
  )
}

/** Saved on leaving the field, as a label is: a name half typed is not a change. */
function NameField({ session }: { session: Session }) {
  const intl = useIntl()
  const stored = session.name ?? ''
  return (
    <TextField
      key={stored}
      label={intl.formatMessage({ id: 'schedule.name' })}
      help={intl.formatMessage({ id: 'schedule.nameHint' })}
      defaultValue={stored}
      maxLength={60}
      data-testid="rules-name"
      onBlur={(event) => {
        const named = SessionName.safeParse(event.target.value)
        const next = named.success ? named.data : null
        if (next === (session.name ?? null)) return
        void renameSession({ sessionId: session.id, name: next })
      }}
    />
  )
}

type RulesValue = { playersPerTeam: number; matchMinutes: MatchLength }

function Rules({ session }: { session: Session }) {
  const intl = useIntl()
  /* Confirmed first, so what is being set shows here until the API has it. */
  const [draft, setDraft] = useState<RulesValue>()
  const value: RulesValue = draft ?? {
    playersPerTeam: session.playersPerTeam,
    matchMinutes: session.matchMinutes,
  }
  const settle = useSettled((next: RulesValue) => {
    void setSessionRules({ sessionId: session.id, ...next }).then(() => {
      /* Unless it moved on while this was on its way. */
      setDraft((current) => (current === next ? undefined : current))
    })
  })
  const lastTimed = useRef(session.matchMinutes ?? fallbackMinutes)
  useEffect(() => {
    if (value.matchMinutes !== null) lastTimed.current = value.matchMinutes
  }, [value.matchMinutes])

  function change(next: RulesValue): void {
    setDraft(next)
    settle(next)
  }

  return (
    <div className="flex flex-col gap-3 pb-2" data-testid="rules">
      <NameField session={session} />
      <Stepper
        label={intl.formatMessage({ id: 'rules.size.default' })}
        help={intl.formatMessage({ id: 'rules.size.help' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
        increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
        min={2}
        max={11}
        value={value.playersPerTeam}
        testId="rules-size"
        onValueChange={(playersPerTeam) => {
          change({ ...value, playersPerTeam })
        }}
      />
      <Switch
        label={intl.formatMessage({ id: 'rules.timed' })}
        help={intl.formatMessage({ id: 'rules.timed.help' })}
        checked={value.matchMinutes !== null}
        onCheckedChange={(timed) => {
          change({ ...value, matchMinutes: timed ? lastTimed.current : null })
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
            change({ ...value, matchMinutes })
          }}
        />
      )}
      {/* Places change only before the day: after that, who played is what counts. */}
      {session.status === 'scheduled' ? <Places session={session} /> : null}
    </div>
  )
}

/** With the court's two full teams and two reserves when a limit is first turned on. */
function startingPlaces(session: Session): number {
  return session.playersPerTeam * 2 + 2
}

/** How many places: a limit, or none. Applies as it is set, like the rules above. */
function Places({ session }: { session: Session }) {
  const intl = useIntl()
  /* `null` is no limit; `undefined` is no change in flight. */
  const [draft, setDraft] = useState<number | null>()
  const value = draft === undefined ? (session.capacity ?? null) : draft
  const settle = useSettled((next: number | null) => {
    void updateSession({ sessionId: session.id, capacity: next }).then(() => {
      setDraft((current) => (current === next ? undefined : current))
    })
  })
  const lastLimit = useRef(session.capacity ?? startingPlaces(session))
  useEffect(() => {
    if (value !== null) lastLimit.current = value
  }, [value])

  function change(next: number | null): void {
    setDraft(next)
    settle(next)
  }

  return (
    <section className="flex flex-col gap-1 border-t border-border pt-3">
      <Switch
        label={intl.formatMessage({ id: 'create.session.capacity.limited' })}
        help={intl.formatMessage({ id: 'rules.capacity.limited.help' })}
        checked={value !== null}
        onCheckedChange={(limited) => {
          change(limited ? lastLimit.current : null)
        }}
      />
      {value === null ? null : (
        <Stepper
          label={intl.formatMessage({ id: 'schedule.capacity' })}
          help={intl.formatMessage({ id: 'rules.capacity.help' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'create.session.capacity.less' })}
          increaseLabel={intl.formatMessage({ id: 'create.session.capacity.more' })}
          min={2}
          max={99}
          value={value}
          testId="rules-capacity"
          onValueChange={change}
        />
      )}
    </section>
  )
}
