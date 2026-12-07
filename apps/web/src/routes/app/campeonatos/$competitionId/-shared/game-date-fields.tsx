import { useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'

/** A game's day and time as the inputs hold them: `YYYY-MM-DD` and `HH:MM`, empty when unset. */
export type GameDateDraft = { day: string; time: string }

/**
 * Only the inputs: whoever mounts it holds the draft and saves it. `min` and
 * `max` are days (`YYYY-MM-DD`).
 */
export function GameDateFields({
  value,
  onChange,
  min,
  max,
  error,
  help,
}: {
  value: GameDateDraft
  onChange: (next: GameDateDraft) => void
  min?: string | undefined
  max?: string | undefined
  error?: string | undefined
  help?: string | undefined
}) {
  const intl = useIntl()
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
        <TextField
          type="date"
          label={intl.formatMessage({ id: 'game.day' })}
          value={value.day}
          required
          data-testid="game-date-day"
          {...(min === undefined ? {} : { min })}
          {...(max === undefined ? {} : { max })}
          {...(error === undefined ? {} : { error })}
          {...(help === undefined ? {} : { help })}
          onChange={(event) => {
            onChange({ ...value, day: event.target.value })
          }}
        />
        <TextField
          type="time"
          label={intl.formatMessage({ id: 'game.time' })}
          value={value.time}
          required
          step={300}
          data-testid="game-date-time"
          onChange={(event) => {
            onChange({ ...value, time: event.target.value })
          }}
        />
      </div>
    </div>
  )
}
