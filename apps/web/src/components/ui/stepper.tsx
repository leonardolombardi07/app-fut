import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { FieldHelp, FieldWarning, RequiredMark } from './field'
import { IconButton } from './icon-button'
import { NumberInput } from './number-input'

type StepperProps = {
  label: string
  help?: string
  /** A discreet warning beside the label: the value differs from what it usually follows. */
  warning?: string
  required?: boolean
  decreaseLabel: string
  increaseLabel: string
  /** Absent: not given yet. The box shows empty and either button starts at `min`. */
  value: number | undefined
  onValueChange: (value: number) => void
  min: number
  max: number
  step?: number
  disabled?: boolean
  testId?: string
}

export function Stepper({
  label,
  help,
  warning,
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
  const labelId = useId()
  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-1">
        <span id={labelId} className="min-w-0 font-semibold break-words">
          {label}
          {required ? <RequiredMark /> : null}
        </span>
        {help === undefined ? null : <FieldHelp label={label} help={help} />}
        {warning === undefined ? null : <FieldWarning label={label} warning={warning} />}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <IconButton
          label={decreaseLabel}
          disabled={disabled || value === undefined || value <= min}
          className="border border-border"
          data-testid={testId === undefined ? undefined : `${testId}-less`}
          onClick={() => {
            if (value !== undefined) onValueChange(Math.max(min, value - step))
          }}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        <NumberInput
          value={value}
          onValueChange={onValueChange}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          labelledBy={labelId}
          className="font-display text-3xl leading-none"
          {...(testId === undefined ? {} : { testId })}
        />
        <IconButton
          label={increaseLabel}
          disabled={disabled || (value !== undefined && value >= max)}
          className="border border-border"
          data-testid={testId === undefined ? undefined : `${testId}-more`}
          onClick={() => {
            onValueChange(value === undefined ? min : Math.min(max, value + step))
          }}
        >
          <Plus aria-hidden="true" />
        </IconButton>
      </span>
    </div>
  )
}
