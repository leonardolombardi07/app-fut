import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/cn'
import { FieldHelp, RequiredMark } from './field'

type SegmentedProps<Value extends string> = {
  /** For assistive technology only, unless `showLabel`. */
  label: string
  showLabel?: boolean
  help?: string
  required?: boolean
  /** Under the options, in place of nothing: what is wrong with the choice (none made). */
  error?: string
  /** The label's "?" still opens. */
  disabled?: boolean
  /** `undefined`: nothing chosen yet, for a choice with no default. */
  value: Value | undefined
  onValueChange: (value: Value) => void
  /** `media` is decorative: the label alone names the option. */
  options: readonly { value: Value; label: string; media?: ReactNode }[]
}

/**
 * Native radios underneath. Grid auto columns: each option gets its label
 * and an equal share of what is left; when the labels do not fit, the
 * longest wrap first, inside the pill rather than out of it.
 */
export function Segmented<Value extends string>({
  label,
  showLabel = false,
  help,
  required = false,
  error,
  disabled = false,
  value,
  onValueChange,
  options,
}: SegmentedProps<Value>) {
  const name = useId()
  const labelId = useId()
  const errorId = useId()
  return (
    /*
     * A shown label is a span the group points at rather than a legend: a
     * legend must be the fieldset's first child, and the "?" sits beside it.
     */
    <fieldset
      aria-labelledby={showLabel ? labelId : undefined}
      aria-describedby={error === undefined ? undefined : errorId}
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
      <div
        className={cn(
          'grid grid-flow-col rounded-full border bg-surface-muted p-1',
          error === undefined ? 'border-border' : 'border-danger',
        )}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1 text-center text-sm leading-tight font-semibold wrap-break-word sm:px-3',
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
      {error === undefined ? null : (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
