import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { SearchBox } from './search-box'

/**
 * A search that costs one icon on a narrow toolbar and opens into the field
 * on a tap; where the toolbar is wide (its `@container` at 2xl and up) it is
 * the field all along. It sits first in the toolbar's group of icons on the
 * right, so it opens leftwards over the room before them. It stays open
 * while it holds a query, so what filters the list is never hidden. Escape
 * clears and closes it.
 *
 * The parent must be a `@container` and give this a flex row to grow in.
 */
export function ExpandingSearch({
  query,
  onQueryChange,
  testId,
  label,
  placeholder,
  className,
}: {
  query: string
  onQueryChange: (query: string) => void
  testId: string
  /** Names the field and its icon; people tables leave it out. */
  label?: string
  placeholder?: string
  /** Sizing of the open field, such as a max width beside other controls. */
  className?: string
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const shown = open || query !== ''

  /* Focus follows the tap that opened it, so the keyboard comes up at once on a phone. */
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  return (
    <>
      <IconButton
        label={label ?? intl.formatMessage({ id: 'roster.search' })}
        data-testid={`${testId}-open`}
        className={cn('size-11 shrink-0 md:size-9 @2xl:hidden', shown && 'hidden')}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Search aria-hidden="true" className="size-4" />
      </IconButton>
      <div className={cn('relative min-w-0 flex-1 @2xl:block', !shown && 'hidden', className)}>
        <SearchBox
          query={query}
          onQueryChange={onQueryChange}
          testId={testId}
          inputRef={input}
          {...(label === undefined ? {} : { label })}
          {...(placeholder === undefined ? {} : { placeholder })}
          onBlur={() => {
            setOpen(false)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            onQueryChange('')
            setOpen(false)
            event.currentTarget.blur()
          }}
        />
      </div>
    </>
  )
}
