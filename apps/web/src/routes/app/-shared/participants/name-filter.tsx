import { displayName, type Player } from '@repo/domain'
import { Search } from 'lucide-react'

/** Accents and case do not matter when looking for a name. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** The words typed, each of which a name must contain. Empty: nothing is filtered. */
export function filterWords(filter: string): string[] {
  return plain(filter)
    .split(/\s+/)
    .filter((word) => word !== '')
}

/** Whether a person's name has every word typed. */
export function nameMatches(player: Player, words: readonly string[]): boolean {
  if (words.length === 0) return true
  const name = plain(displayName(player))
  return words.every((word) => name.includes(word))
}

/**
 * A box that narrows the lists below it to the names typed. Escape on an
 * empty box closes it, through `onClose`.
 */
export function NameFilter({
  value,
  onChange,
  onClose,
  label,
  placeholder,
  testId,
}: {
  value: string
  onChange: (value: string) => void
  onClose: () => void
  label: string
  placeholder: string
  testId: string
}) {
  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
      />
      <input
        type="search"
        autoFocus
        value={value}
        aria-label={label}
        placeholder={placeholder}
        data-testid={testId}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || value !== '') return
          onClose()
        }}
        className="min-h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-base text-text outline-none placeholder:text-text-muted focus:border-action md:min-h-10 md:text-sm"
      />
    </div>
  )
}
