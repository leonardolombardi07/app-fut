import { SessionName, type MatchLength, type Session } from '@repo/domain'
import { useEffect, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { TextField } from '@/components/ui/field'
import { renameSession, setSessionRules } from '@/lib/data'
import { useSettled } from '../../../-shared/use-settled'

const fallbackMinutes = 10

/** How this day is played: team size and match length. Applies as it is set. */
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
      description={intl.formatMessage({ id: 'rules.description' })}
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
      hint={intl.formatMessage({ id: 'schedule.nameHint' })}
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
        label={intl.formatMessage({ id: 'rules.size' })}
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
      <p className="text-sm text-text-muted">
        <FormattedMessage id="rules.size.hint" />
      </p>
      <Switch
        label={intl.formatMessage({ id: 'rules.timed' })}
        checked={value.matchMinutes !== null}
        onCheckedChange={(timed) => {
          change({ ...value, matchMinutes: timed ? lastTimed.current : null })
        }}
      />
      {value.matchMinutes === null ? null : (
        <Slider
          label={intl.formatMessage({ id: 'rules.minutes' })}
          min={1}
          max={180}
          value={value.matchMinutes}
          testId="rules-minutes"
          onValueChange={(matchMinutes) => {
            change({ ...value, matchMinutes })
          }}
        />
      )}
    </div>
  )
}
