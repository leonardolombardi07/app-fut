import { Minus, Plus } from 'lucide-react'
import { FieldHelp, RequiredMark } from './field'
import { IconButton } from './icon-button'

type StepperProps = {
  /** Names what is being counted. Shown next to the control. */
  label: string
  /** An explanation behind a "?" beside the label. */
  help?: string
  /** Marks the label as required: the form cannot be sent without this value. */
  required?: boolean
  /** Name of the minus button, e.g. "One goal fewer for Azul". */
  decreaseLabel: string
  /** Name of the plus button. */
  increaseLabel: string
  value: number
  onValueChange: (value: number) => void
  min: number
  max: number
  /** How much one tap changes, e.g. 5 for minutes. */
  step?: number
  disabled?: boolean
  testId?: string
}

/** A small whole number changed one tap at a time: goals, team size, minutes. */
export function Stepper({
  label,
  help,
  required = false,
  decreaseLabel,
  increaseLabel,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  disabled = false,
  testId,
}: StepperProps) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 font-semibold break-words">
          {label}
          {required ? <RequiredMark /> : null}
        </span>
        {help === undefined ? null : <FieldHelp label={label} help={help} />}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <IconButton
          label={decreaseLabel}
          disabled={disabled || value <= min}
          className="border border-border"
          data-testid={testId === undefined ? undefined : `${testId}-less`}
          onClick={() => {
            onValueChange(Math.max(min, value - step))
          }}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        <output
          className="min-w-10 text-center font-display text-3xl leading-none"
          data-testid={testId}
        >
          {value}
        </output>
        <IconButton
          label={increaseLabel}
          disabled={disabled || value >= max}
          className="border border-border"
          data-testid={testId === undefined ? undefined : `${testId}-more`}
          onClick={() => {
            onValueChange(Math.min(max, value + step))
          }}
        >
          <Plus aria-hidden="true" />
        </IconButton>
      </span>
    </div>
  )
}
