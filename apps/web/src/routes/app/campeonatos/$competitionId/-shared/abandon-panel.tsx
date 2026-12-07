import { AbandonDecision, MatchMinute, type Match } from '@repo/domain'
import { CloudLightning } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { abandonGame } from '@/lib/data'

/**
 * A game that stopped before its end, and what it is worth. Confirmed and in
 * the history; a different decision later is a new one, and the latest stands.
 */
export function AbandonPanel({
  match,
  home,
  away,
  decided,
}: {
  match: Match
  home: string
  away: string
  /** The decision that stands, if the game was abandoned already. */
  decided: AbandonDecision | undefined
}) {
  const intl = useIntl()
  const heading = useId()
  const [open, setOpen] = useState(false)
  const [decision, setDecision] = useState<AbandonDecision>(decided ?? 'pending')
  const [known, setKnown] = useState(false)
  const [minute, setMinute] = useState(20)
  const [saving, setSaving] = useState(false)

  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        data-testid="game-abandon"
        onClick={() => {
          setOpen(true)
        }}
      >
        <CloudLightning aria-hidden="true" className="size-4" />
        <FormattedMessage id={decided ? 'game.abandon.decide' : 'game.abandon.open'} />
      </Button>
    )
  }

  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-3 rounded-2xl border border-border p-4"
      data-testid="abandon-panel"
    >
      <div className="flex items-center gap-1">
        <h4 id={heading} className="font-semibold">
          <FormattedMessage id="game.abandon.title" />
        </h4>
        <FieldHelp
          label={intl.formatMessage({ id: 'game.abandon.title' })}
          help={intl.formatMessage({ id: 'game.abandon.description' })}
        />
      </div>
      {decided ? null : (
        <div className="flex flex-col gap-2">
          <Switch
            label={intl.formatMessage({ id: 'game.abandon.minute' })}
            checked={known}
            onCheckedChange={setKnown}
          />
          {known ? (
            <Stepper
              label={intl.formatMessage({ id: 'game.abandon.minute' })}
              decreaseLabel={intl.formatMessage({ id: 'game.abandon.minute.less' })}
              increaseLabel={intl.formatMessage({ id: 'game.abandon.minute.more' })}
              min={1}
              max={240}
              value={minute}
              testId="abandon-minute"
              onValueChange={setMinute}
            />
          ) : null}
        </div>
      )}
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">
          <FormattedMessage id="game.abandon.decision" />
        </legend>
        {AbandonDecision.options.map((option) => (
          <label
            key={option}
            className="flex min-h-11 items-start gap-3 rounded-xl px-2 py-2 hover:bg-surface-muted"
          >
            <input
              type="radio"
              name={`abandon-${match.id}`}
              value={option}
              checked={decision === option}
              data-testid={`abandon-${option}`}
              className="mt-1"
              onChange={() => {
                setDecision(option)
              }}
            />
            <span className="flex flex-col">
              <span className="font-semibold">
                <FormattedMessage
                  id={`abandon.${option}`}
                  values={{ team: option === 'awardAway' ? away : home }}
                />
              </span>
              <span className="text-sm text-text-muted">
                <FormattedMessage
                  id={
                    option === 'awardHome' || option === 'awardAway'
                      ? 'abandon.award.explain'
                      : `abandon.${option}.explain`
                  }
                />
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-text-muted">
        <FormattedMessage id="game.abandon.explain" />
      </p>
      <div className="flex gap-2">
        <Button
          pending={saving}
          data-testid="abandon-confirm"
          onClick={() => {
            setSaving(true)
            void abandonGame({
              matchId: match.id,
              decision,
              ...(known && !decided ? { minute: MatchMinute.parse(minute) } : {}),
            }).then((ok) => {
              setSaving(false)
              if (ok) setOpen(false)
            })
          }}
        >
          <FormattedMessage id="game.abandon.confirm" />
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false)
          }}
        >
          <FormattedMessage id="game.abandon.cancel" />
        </Button>
      </div>
    </section>
  )
}
