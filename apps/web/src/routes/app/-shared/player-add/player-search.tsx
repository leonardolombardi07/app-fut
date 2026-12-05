import { Combobox as BaseCombobox } from '@base-ui/react/combobox'
import { type Player, type PlayerId } from '@repo/domain'
import { Search } from 'lucide-react'
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'

/** Someone who can be picked, with a short fact after the name: where they are, or why not. */
export type Candidate = {
  player: Player
  name: string
  detail?: string | undefined
  disabled?: boolean | undefined
}

/** People under one heading, such as "Participantes". */
export type CandidateGroup = {
  key: string
  label: string
  people: readonly Candidate[]
  /** Listed before anything is typed, as a shortcut; the others wait for a name. */
  idle?: boolean | undefined
}

type Option = { value: PlayerId; label: string; candidate: Candidate }
type Section = { value: string; items: Option[] }

/** Long enough to skip the keystrokes in a word, short enough to feel live. */
const debounceMs = 150
/** A heading lists the first ones that match; typing more finds the rest. */
const perGroup = 40

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function useDebounced<Value>(value: Value, ms: number): Value {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value)
    }, ms)
    return () => {
      clearTimeout(timer)
    }
  }, [value, ms])
  return settled
}

/**
 * A search box that suggests people while typing, under headings, with their
 * faces: Enter or a click picks the one highlighted. It runs no command: the
 * caller decides what picking means (into a team, onto the day's list) and
 * keeps the text, so a "new player" button beside it can use the name.
 * Matching ignores case and accents, and waits for a pause in the typing.
 */
export function PlayerSearch({
  label,
  placeholder,
  emptyText,
  groups,
  query,
  onQueryChange,
  onPick,
  onEscape,
  side = 'bottom',
  autoFocus = false,
  testId,
}: {
  /** Names the box for assistive technology. */
  label: string
  placeholder: string
  /** Said when a name matches nobody. */
  emptyText: string
  groups: readonly CandidateGroup[]
  query: string
  onQueryChange: (query: string) => void
  onPick: (playerId: PlayerId) => void
  /** Escape with the list already shut: the caller may close what holds the box. */
  onEscape?: (() => void) | undefined
  /** Where the list opens: above the box at the foot of a column, so it stays in sight. */
  side?: 'top' | 'bottom'
  autoFocus?: boolean
  testId: string
}) {
  const [open, setOpen] = useState(autoFocus)
  const settled = useDebounced(query, debounceMs)

  const sections = useMemo<Section[]>(() => {
    const words = plain(settled)
      .split(/\s+/)
      .filter((word) => word !== '')
    return groups.flatMap((group) => {
      if (words.length === 0 && group.idle !== true) return []
      const items = group.people
        .filter((candidate) => {
          const name = plain(candidate.name)
          return words.every((word) => name.includes(word))
        })
        .slice(0, perGroup)
        .map((candidate) => ({ value: candidate.player.id, label: candidate.name, candidate }))
      return items.length === 0 ? [] : [{ value: group.label, items }]
    })
  }, [groups, settled])
  const typed = settled.trim() !== ''
  /* Nobody found is said under the box, not in a list that could cover what is beside it. */
  const shown = open && sections.length > 0

  return (
    <BaseCombobox.Root
      items={sections}
      filter={null}
      value={null}
      autoHighlight
      open={shown}
      onOpenChange={setOpen}
      inputValue={query}
      onInputValueChange={(next: string, details: BaseCombobox.Root.ChangeEventDetails) => {
        /*
         * Only what is typed. On closing, Base UI puts the selected label back
         * in the box, which here is always none: as the list closes whenever a
         * name matches nobody, that would erase the name being typed.
         */
        if (details.reason !== 'input-change') return
        onQueryChange(next)
        setOpen(true)
      }}
      itemToStringLabel={(option: Option) => option.label}
      isItemEqualToValue={(item: Option, current: Option) => item.value === current.value}
      onValueChange={(option: Option | null) => {
        if (option === null) return
        onPick(option.value)
        /* Ready for the next one, as Trello keeps its composer open. */
        onQueryChange('')
        setOpen(true)
      }}
    >
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
        />
        <BaseCombobox.Input
          aria-label={label}
          placeholder={placeholder}
          autoFocus={autoFocus}
          data-testid={`${testId}-input`}
          onFocus={() => {
            setOpen(true)
          }}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Escape' && !shown) onEscape?.()
          }}
          className="min-h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-base text-text outline-none placeholder:text-text-muted focus:border-action md:min-h-10 md:text-sm"
        />
      </div>
      <p role="status" className="text-xs text-text-muted empty:hidden">
        {typed && sections.length === 0 ? emptyText : null}
      </p>
      <BaseCombobox.Portal>
        <BaseCombobox.Positioner
          side={side}
          sideOffset={6}
          align="start"
          collisionPadding={8}
          className="z-50 flex max-h-(--available-height) flex-col outline-none"
        >
          <BaseCombobox.Popup
            initialFocus={false}
            data-testid={`${testId}-list`}
            className="flex max-h-80 min-h-0 w-(--anchor-width) max-w-dvw min-w-64 flex-col overflow-hidden rounded-xl border border-border bg-surface text-text shadow-lg outline-none"
          >
            <BaseCombobox.List className="min-h-0 flex-1 scroll-popup overflow-y-auto overscroll-contain p-1 empty:hidden">
              {(section: Section) => (
                <BaseCombobox.Group
                  key={section.value}
                  items={section.items}
                  className="border-t border-border pt-1 first:border-t-0 first:pt-0"
                >
                  <BaseCombobox.GroupLabel className="px-3 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
                    {section.value}
                  </BaseCombobox.GroupLabel>
                  <BaseCombobox.Collection>
                    {(option: Option) => (
                      <BaseCombobox.Item
                        key={option.value}
                        value={option}
                        disabled={option.candidate.disabled === true}
                        data-testid={`${testId}-${option.value}`}
                        className={cn(
                          'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 text-left select-none',
                          'data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-surface-muted',
                        )}
                      >
                        <PlayerAvatar player={option.candidate.player} size="sm" zoomable={false} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-base md:text-sm">{option.label}</span>
                          {option.candidate.detail === undefined ? null : (
                            <span className="truncate text-xs text-text-muted">
                              {option.candidate.detail}
                            </span>
                          )}
                        </span>
                      </BaseCombobox.Item>
                    )}
                  </BaseCombobox.Collection>
                </BaseCombobox.Group>
              )}
            </BaseCombobox.List>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  )
}
