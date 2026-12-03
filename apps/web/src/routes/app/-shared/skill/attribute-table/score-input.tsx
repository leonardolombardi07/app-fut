import { type SkillScore } from '@repo/domain'
import { useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'

/** A whole number from 0 to 100, or `undefined` for anything else. */
function parsedScore(text: string): number | undefined {
  const trimmed = text.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return undefined
  const value = Number(trimmed)
  return value <= 100 ? value : undefined
}

/** How many rows each key moves: down, as a spreadsheet does, and up. */
const steps: Partial<Record<string, number>> = {
  Enter: 1,
  ShiftEnter: -1,
  ArrowDown: 1,
  ArrowUp: -1,
}

/** Moves focus to the same column `by` rows away, as a spreadsheet does. */
function moveFocus(from: HTMLInputElement, by: number): boolean {
  const table = from.closest('table')
  const row = Number(from.dataset.editRow) + by
  const column = from.dataset.editColumn
  if (!table || column === undefined) return false
  const target = table.querySelector<HTMLInputElement>(
    `input[data-edit-row="${String(row)}"][data-edit-column="${column}"]`,
  )
  if (!target) return false
  target.focus()
  return true
}

/**
 * A score the organizer types over, right in the table. It reads as plain
 * text until touched. Enter or leaving puts it in the table's draft; Escape
 * puts the number back. Enter and the arrow keys go down and up
 * the column.
 */
export function ScoreInput({
  value,
  label,
  rowIndex,
  columnId,
  testId,
  pending = false,
  onCommit,
}: {
  value: SkillScore | null
  /** Says which player and which attribute, as the cell alone does not. */
  label: string
  /** Where the row is shown, to move up and down the column. */
  rowIndex: number
  columnId: string
  testId: string
  /** Changed and not saved yet: outlined until the table's save. */
  pending?: boolean
  onCommit: (value: number) => void
}) {
  const format = useFormat()
  /* What is being typed, while it is being typed. */
  const [draft, setDraft] = useState<string>()
  const shown = value === null ? '' : format.score(value)
  const invalid = draft !== undefined && draft.trim() !== '' && parsedScore(draft) === undefined

  function commit(): void {
    if (draft === undefined) return
    const next = parsedScore(draft)
    setDraft(undefined)
    if (next !== undefined && next !== value) onCommit(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const input = event.currentTarget
    if (event.key === 'Escape' && draft !== undefined) {
      /* Only the edit: a second Escape is the page's (it leaves full screen). */
      event.preventDefault()
      event.stopPropagation()
      setDraft(undefined)
      return
    }
    const by = steps[event.shiftKey && event.key === 'Enter' ? 'ShiftEnter' : event.key] ?? 0
    if (by === 0) return
    event.preventDefault()
    commit()
    if (!moveFocus(input, by) && event.key === 'Enter') input.select()
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      enterKeyHint="next"
      autoComplete="off"
      maxLength={3}
      aria-label={label}
      aria-invalid={invalid || undefined}
      placeholder={unknownValue}
      data-testid={testId}
      data-edit-row={rowIndex}
      data-edit-column={columnId}
      value={draft ?? shown}
      className={cn(
        'h-9 w-11 rounded-md md:h-8 border bg-transparent text-center tabular-nums',
        pending ? 'border-warning' : 'border-transparent',
        'hover:border-border focus:border-action focus:bg-surface focus:outline-none',
        'placeholder:text-text-muted aria-invalid:border-danger',
      )}
      onFocus={(event) => {
        event.currentTarget.select()
      }}
      onChange={(event) => {
        setDraft(event.target.value)
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}
