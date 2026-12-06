import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { FieldHelp, RequiredMark } from './field'

/** An unset value is a dash, never a zero. */
const unsetMark = '-'

type SliderProps = {
  label: string
  /** An explanation behind a "?" beside the label. */
  help?: string
  /**
   * A control of its own beside the label, in place of `help`: a "?" that
   * knows more than a sentence, such as an attribute's.
   */
  info?: ReactNode
  /** Marks the label as required: the form cannot be sent without this value. */
  required?: boolean
  /** `null` is unset: shown as a dash and never as zero. */
  value: number | null
  onValueChange: (value: number) => void
  min?: number
  max?: number
  /** Where the thumb rests while the value is unset. */
  restAt?: number
  size?: 'sm' | 'base'
  disabled?: boolean
  testId?: string
}

/**
 * A value on a range: drag it, or type it. The typed number applies as soon as
 * it is valid, and falls back to the real value when left invalid.
 */
export function Slider({
  label,
  help,
  info,
  required = false,
  value,
  onValueChange,
  min = 0,
  max = 100,
  restAt,
  size = 'base',
  disabled = false,
  testId,
}: SliderProps) {
  const id = useId()
  /* What is being typed, while it is being typed. */
  const [draft, setDraft] = useState<string>()
  return (
    <div
      className={cn(
        'grid grid-cols-5 items-center gap-x-3',
        size === 'sm' ? 'min-h-11' : 'min-h-12',
      )}
    >
      <span className="col-span-2 flex min-w-0 items-center gap-1">
        <label
          htmlFor={id}
          className={cn('min-w-0 break-words', size === 'sm' ? 'text-sm' : 'font-semibold')}
        >
          {label}
          {required ? <RequiredMark /> : null}
        </label>
        {info ?? (help === undefined ? null : <FieldHelp label={label} help={help} />)}
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value ?? restAt ?? Math.round((min + max) / 2)}
        disabled={disabled}
        onChange={(event) => {
          setDraft(undefined)
          onValueChange(Number(event.target.value))
        }}
        className={cn('col-span-2 h-11 w-full accent-action', value === null && 'opacity-50')}
      />
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        value={draft ?? value ?? ''}
        placeholder={unsetMark}
        disabled={disabled}
        data-testid={testId}
        onChange={(event) => {
          const text = event.target.value
          setDraft(text)
          const typed = Number(text)
          if (text !== '' && Number.isInteger(typed) && typed >= min && typed <= max) {
            onValueChange(typed)
          }
        }}
        onBlur={() => {
          setDraft(undefined)
        }}
        className="min-h-11 w-full rounded-lg border border-border bg-surface text-center font-semibold text-text"
      />
    </div>
  )
}
