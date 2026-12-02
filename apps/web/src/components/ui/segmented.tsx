import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/cn'

type SegmentedProps<Value extends string> = {
  /** Names the choice for assistive technology. */
  label: string
  value: Value
  onValueChange: (value: Value) => void
  /** `media` sits before the label and is decorative: the label alone names the option. */
  options: readonly { value: Value; label: string; media?: ReactNode }[]
}

/** Pick one of a few options that fit on one line. Native radios underneath. */
export function Segmented<Value extends string>({
  label,
  value,
  onValueChange,
  options,
}: SegmentedProps<Value>) {
  const name = useId()
  return (
    <fieldset className="flex rounded-full border border-border bg-surface-muted p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
            option.value === value ? 'bg-action text-on-action' : 'text-text',
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => {
              onValueChange(option.value)
            }}
            className="sr-only"
          />
          {option.media === undefined ? null : <span aria-hidden="true">{option.media}</span>}
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}
