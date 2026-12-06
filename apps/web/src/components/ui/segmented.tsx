import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/cn'
import { FieldHelp, RequiredMark } from './field'

type SegmentedProps<Value extends string> = {
  /** Names the choice: for assistive technology only, unless `showLabel`. */
  label: string
  /** Shows the label above the options, as a field's label. */
  showLabel?: boolean
  /** An explanation behind a "?" beside the shown label. */
  help?: string
  /** Marks the shown label as required: the form cannot be sent without a choice. */
  required?: boolean
  /** Options cannot be changed; the label's "?" still opens. */
  disabled?: boolean
  value: Value
  onValueChange: (value: Value) => void
  /** `media` sits before the label and is decorative: the label alone names the option. */
  options: readonly { value: Value; label: string; media?: ReactNode }[]
}

/** Pick one of a few options that fit on one line. Native radios underneath. */
export function Segmented<Value extends string>({
  label,
  showLabel = false,
  help,
  required = false,
  disabled = false,
  value,
  onValueChange,
  options,
}: SegmentedProps<Value>) {
  const name = useId()
  const labelId = useId()
  return (
    /*
     * A shown label is a span the group points at rather than a legend: a
     * legend must be the fieldset's first child, and the "?" sits beside it.
     */
    <fieldset
      aria-labelledby={showLabel ? labelId : undefined}
      className={cn('flex min-w-0 flex-col', showLabel && 'gap-1.5')}
    >
      {showLabel ? (
        <div className="flex items-center gap-1">
          <span id={labelId} className="text-sm font-semibold">
            {label}
            {required ? <RequiredMark /> : null}
          </span>
          {help === undefined ? null : <FieldHelp label={label} help={help} />}
        </div>
      ) : (
        <legend className="sr-only">{label}</legend>
      )}
      <div className="flex rounded-full border border-border bg-surface-muted p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-center text-sm font-semibold whitespace-nowrap sm:px-3',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
              option.value === value ? 'bg-action text-on-action' : 'text-text',
              disabled && 'cursor-default opacity-60',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={disabled}
              onChange={() => {
                onValueChange(option.value)
              }}
              className="sr-only"
            />
            {option.media === undefined ? null : <span aria-hidden="true">{option.media}</span>}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
