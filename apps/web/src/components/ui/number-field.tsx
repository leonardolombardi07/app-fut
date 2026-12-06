import { Minus, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { cn } from '@/lib/cn'
import { Chrome, control, type FieldChrome } from './field'
import { IconButton } from './icon-button'

/**
 * A whole number in a range, typed or stepped. Only digits go in, and what is
 * typed outside the range is pulled back to its nearest end on leaving, so
 * nothing invalid is ever kept. Empty means not known: the first step starts
 * from `start`, which is also shown as the placeholder.
 */
export function NumberField({
  label,
  hint,
  help,
  required = false,
  error,
  value,
  onValueChange,
  min,
  max,
  start,
  step = 1,
  decreaseLabel,
  increaseLabel,
  disabled = false,
  'data-testid': testId,
}: FieldChrome & {
  value: number | undefined
  /** `null` when emptied. Called only with a value that changed. */
  onValueChange: (value: number | null) => void
  min: number
  max: number
  /** Where stepping starts from empty; a typical value. */
  start: number
  step?: number
  decreaseLabel: string
  increaseLabel: string
  disabled?: boolean
  'data-testid'?: string
}) {
  const id = useId()
  /* What is in the box while it is being typed; the value otherwise. */
  const [draft, setDraft] = useState<string | null>(null)
  const described = error !== undefined || hint !== undefined

  function clamp(next: number): number {
    return Math.min(max, Math.max(min, next))
  }

  function save(next: number | null): void {
    if (next !== (value ?? null)) onValueChange(next)
  }

  function stepBy(direction: 1 | -1): void {
    setDraft(null)
    save(value === undefined ? start : clamp(value + direction * step))
  }

  function commit(): void {
    if (draft === null) return
    setDraft(null)
    if (draft === '') {
      save(null)
      return
    }
    /* "19" for a year is unfinished, not 1916: too few digits keeps what was there. */
    if (draft.length < String(min).length) return
    save(clamp(Number(draft)))
  }

  return (
    <Chrome
      id={id}
      label={label}
      required={required}
      {...(hint === undefined ? {} : { hint })}
      {...(help === undefined ? {} : { help })}
      {...(error === undefined ? {} : { error })}
    >
      <div
        className={cn(
          control,
          'flex min-h-12 items-center gap-1 px-1 has-focus-visible:border-action',
          disabled && 'opacity-60',
        )}
      >
        <IconButton
          label={decreaseLabel}
          disabled={disabled || (value !== undefined && value <= min)}
          data-testid={testId === undefined ? undefined : `${testId}-less`}
          onClick={() => {
            stepBy(-1)
          }}
        >
          <Minus aria-hidden="true" />
        </IconButton>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={String(max).length}
          placeholder={String(start)}
          disabled={disabled}
          value={draft ?? (value === undefined ? '' : String(value))}
          aria-invalid={error !== undefined || undefined}
          aria-required={required || undefined}
          aria-describedby={described ? `${id}-message` : undefined}
          data-testid={testId}
          className="min-w-0 flex-1 bg-transparent text-center text-base tabular-nums outline-none placeholder:text-text-muted"
          onFocus={(event) => {
            /* Selected whole, so a new number replaces the old one. */
            event.currentTarget.select()
          }}
          onMouseUp={(event) => {
            event.preventDefault()
          }}
          onChange={(event) => {
            setDraft(event.target.value.replace(/\D/g, ''))
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault()
              stepBy(event.key === 'ArrowUp' ? 1 : -1)
            }
          }}
        />
        <IconButton
          label={increaseLabel}
          disabled={disabled || (value !== undefined && value >= max)}
          data-testid={testId === undefined ? undefined : `${testId}-more`}
          onClick={() => {
            stepBy(1)
          }}
        >
          <Plus aria-hidden="true" />
        </IconButton>
      </div>
    </Chrome>
  )
}
