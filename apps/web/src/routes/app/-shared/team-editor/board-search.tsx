import { type PlayerId } from '@repo/domain'
import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { SearchBox } from '../data-table/search-box'

/**
 * The magnifier and whether its field shows. The field stays open while it
 * holds a query, so what dims the board is never hidden.
 */
export function useBoardSearch(query: string) {
  const [open, setOpen] = useState(false)
  return {
    shown: open || query !== '',
    open() {
      setOpen(true)
    },
    close() {
      setOpen(false)
    },
  }
}

export type BoardSearchState = ReturnType<typeof useBoardSearch>

/** In the toolbar: opens the field, which has a row of its own under it. */
export function BoardSearchButton({ search }: { search: BoardSearchState }) {
  const intl = useIntl()
  return (
    <IconButton
      label={intl.formatMessage({ id: 'board.filter.name' })}
      data-testid="board-search-open"
      aria-pressed={search.shown}
      className={cn('size-11 shrink-0 md:size-10', search.shown && 'bg-surface')}
      onClick={() => {
        search.open()
      }}
    >
      <Search aria-hidden="true" className="size-5" />
    </IconButton>
  )
}

/**
 * The one field, full width on a phone. As the name is typed, whoever it
 * finds first is brought into sight: a column or a pitch off to the side
 * scrolls to them.
 */
export function BoardSearchField({
  search,
  query,
  onQueryChange,
  first,
  within,
}: {
  search: BoardSearchState
  query: string
  onQueryChange: (query: string) => void
  /** The first one the query finds, in board order. */
  first: PlayerId | undefined
  /** Where the cards are drawn. */
  within: RefObject<HTMLElement | null>
}) {
  const intl = useIntl()
  const input = useRef<HTMLInputElement>(null)

  /* Focus follows the tap that opened it, so the keyboard comes up at once on a phone. */
  useEffect(() => {
    if (search.shown) input.current?.focus()
  }, [search.shown])

  useEffect(() => {
    if (first === undefined || query.trim() === '') return
    const card = within.current?.querySelector(
      `[data-testid^="board-player-"][data-testid$="-${first}"]`,
    )
    card?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [first, query, within])

  if (!search.shown) return null
  return (
    <div className="relative w-full md:max-w-sm" data-testid="board-search">
      <SearchBox
        query={query}
        onQueryChange={onQueryChange}
        testId="board-search-field"
        inputRef={input}
        label={intl.formatMessage({ id: 'board.filter.name' })}
        placeholder={intl.formatMessage({ id: 'board.filter.name' })}
        onBlur={() => {
          search.close()
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          onQueryChange('')
          search.close()
          event.currentTarget.blur()
        }}
      />
    </div>
  )
}
