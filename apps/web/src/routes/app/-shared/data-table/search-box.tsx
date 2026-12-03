import { Search, X } from 'lucide-react'
import { useId, type FocusEvent, type KeyboardEvent, type Ref } from 'react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'

/** A table's search: full width on a phone, a pill beside the controls where there is room. */
export function SearchBox({
  query,
  onQueryChange,
  testId,
  inputRef,
  onBlur,
  onKeyDown,
  label,
  placeholder,
}: {
  query: string
  onQueryChange: (query: string) => void
  testId: string
  inputRef?: Ref<HTMLInputElement>
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** Names the field; people tables leave it out. */
  label?: string
  placeholder?: string
}) {
  const intl = useIntl()
  const id = useId()
  const clearLabel = intl.formatMessage({ id: 'attribute.table.search.clear' })
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label ?? intl.formatMessage({ id: 'roster.search' })}
      </label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
      />
      <input
        id={id}
        ref={inputRef}
        {...(onBlur === undefined ? {} : { onBlur })}
        {...(onKeyDown === undefined ? {} : { onKeyDown })}
        /* Not type="search": its own clear button is too small to tap. */
        type="text"
        role="searchbox"
        enterKeyHint="search"
        autoComplete="off"
        value={query}
        placeholder={placeholder ?? intl.formatMessage({ id: 'roster.searchPlaceholder' })}
        data-testid={testId}
        className="min-h-11 w-full rounded-full border border-border bg-surface pr-10 pl-9 text-base text-text placeholder:text-text-muted md:min-h-9 md:text-sm"
        onChange={(event) => {
          onQueryChange(event.target.value)
        }}
      />
      {query === '' ? null : (
        <Tooltip label={clearLabel}>
          <button
            type="button"
            aria-label={clearLabel}
            data-testid={`${testId}-clear`}
            className="absolute top-1/2 right-0.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted md:size-8"
            onClick={() => {
              onQueryChange('')
            }}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </Tooltip>
      )}
    </>
  )
}
