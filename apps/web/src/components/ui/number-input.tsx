import { useState } from 'react'
import { cn } from '@/lib/cn'

function widthOf(max: number): string {
  const digits = String(max).length
  return digits <= 2 ? 'w-14' : digits === 3 ? 'w-18' : 'w-24'
}

/**
 * What is typed is kept on leaving the box (or on Enter), so a live setting
 * never receives the "2" on the way to "20"; an empty box goes back to the
 * value. With no value yet (`undefined`, a number the person must give) the
 * box shows empty and outlined, so it reads as something to fill.
 */
export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  disabled = false,
  labelledBy,
  label,
  className,
  testId,
}: {
  value: number | undefined
  onValueChange: (value: number) => void
  min: number
  max: number
  step?: number
  disabled?: boolean
  labelledBy?: string
  /** When no visible text names it. */
  label?: string
  className?: string
  testId?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function clamp(next: number): number {
    return Math.min(max, Math.max(min, next))
  }

  function save(next: number): void {
    if (next !== value) onValueChange(next)
  }

  function commit(): void {
    if (draft === null) return
    setDraft(null)
    if (draft !== '') save(clamp(Number(draft)))
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      role="spinbutton"
      {...(value === undefined ? {} : { 'aria-valuenow': value })}
      aria-valuemin={min}
      aria-valuemax={max}
      {...(labelledBy === undefined ? {} : { 'aria-labelledby': labelledBy })}
      {...(label === undefined ? {} : { 'aria-label': label })}
      maxLength={String(max).length}
      disabled={disabled}
      value={draft ?? (value === undefined ? '' : String(value))}
      data-testid={testId}
      className={cn(
        widthOf(max),
        'shrink-0 rounded-lg border-2 bg-transparent py-1 text-center tabular-nums outline-none',
        value === undefined && draft === null ? 'border-border' : 'border-transparent',
        'hover:border-border focus:border-action disabled:opacity-50 disabled:hover:border-transparent',
        className,
      )}
      onFocus={(event) => {
        event.currentTarget.select()
      }}
      onMouseUp={(event) => {
        /* A click that focused the box would otherwise drop the selection it just made. */
        event.preventDefault()
      }}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '')
        setDraft(digits)
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
          return
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          setDraft(null)
          save(value === undefined ? min : clamp(value + (event.key === 'ArrowUp' ? step : -step)))
        }
      }}
    />
  )
}
