import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type RefObject } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'

export const pageSizes = [25, 50, 100] as const
export type PageSize = (typeof pageSizes)[number]

/** A group of a few dozen people fits on one page; a league's player list does not. */
const defaultSize: PageSize = 50

function isPageSize(value: number): value is PageSize {
  return pageSizes.some((size) => size === value)
}

export type Pages<Row> = {
  /** The rows of the page shown. */
  rows: readonly Row[]
  /** Index of the page's first row in the whole list. */
  first: number
  index: number
  count: number
  size: PageSize
  total: number
  setIndex: (index: number) => void
  setSize: (size: PageSize) => void
}

function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => Object.is(item, b[index]))
}

/**
 * Pages of a list that is already filtered, sorted and in the order shown, so
 * places and ranks are counted over the whole list, not the page. A new
 * search, filter or order (`resetOn`, compared item by item) goes back to the
 * first page; a live edit of a row keeps the page. A list that shrinks under
 * the page shows its last page.
 *
 * The page is not in the address: the search, filters and order it depends
 * on are not either, and a page number without them would point nowhere.
 */
export function usePages<Row>(
  all: readonly Row[],
  {
    resetOn,
    scroller,
  }: {
    resetOn: readonly unknown[]
    /** Brought back to the top when the page changes. */
    scroller?: RefObject<HTMLElement | null>
  },
): Pages<Row> {
  const [index, setIndexState] = useState(0)
  const [size, setSizeState] = useState<PageSize>(defaultSize)
  const [seen, setSeen] = useState(resetOn)
  if (!sameItems(seen, resetOn)) {
    setSeen(resetOn)
    setIndexState(0)
  }
  const total = all.length
  const count = Math.max(1, Math.ceil(total / size))
  const current = Math.min(index, count - 1)
  const first = current * size

  function toTop(): void {
    scroller?.current?.scrollTo({ top: 0 })
  }

  return {
    rows: total <= size ? all : all.slice(first, first + size),
    first,
    index: current,
    count,
    size,
    total,
    setIndex: (next) => {
      setIndexState(Math.max(0, Math.min(next, count - 1)))
      toTop()
    },
    setSize: (next) => {
      /* The first row on screen stays on the new page. */
      setSizeState(next)
      setIndexState(Math.floor(first / next))
      toTop()
    },
  }
}

/**
 * Under a table: the rows on the page, the page size and the way to the
 * pages before and after. Nothing while the whole list fits on the
 * smallest page.
 */
export function Pager<Row>({ pages, testId }: { pages: Pages<Row>; testId: string }) {
  const intl = useIntl()
  const smallest = pageSizes[0]
  if (pages.total <= smallest) return null
  const last = Math.min(pages.first + pages.size, pages.total)
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'table.pages' })}
      className="flex shrink-0 items-center justify-end gap-1 text-xs text-text-muted"
      data-testid={`${testId}-pager`}
    >
      <Menu
        trigger={
          <button
            type="button"
            data-testid={`${testId}-page-size`}
            className="inline-flex min-h-11 items-center rounded-full px-2 font-semibold hover:bg-surface-muted md:min-h-8"
          >
            <FormattedMessage id="table.pages.sizeValue" values={{ count: pages.size }} />
          </button>
        }
      >
        <MenuRadioGroup
          heading={<FormattedMessage id="table.pages.size" />}
          value={String(pages.size)}
          onValueChange={(value) => {
            const size = Number(value)
            if (isPageSize(size)) pages.setSize(size)
          }}
        >
          {pageSizes.map((size) => (
            <MenuRadioItem
              key={size}
              value={String(size)}
              testId={`${testId}-page-size-${String(size)}`}
            >
              {intl.formatNumber(size)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </Menu>
      <p className="px-1 tabular-nums" aria-live="polite" data-testid={`${testId}-page-range`}>
        <FormattedMessage
          id="table.pages.range"
          values={{ first: pages.first + 1, last, total: pages.total }}
        />
      </p>
      <IconButton
        label={intl.formatMessage({ id: 'table.pages.previous' })}
        data-testid={`${testId}-page-previous`}
        className="size-11 md:size-8"
        disabled={pages.index === 0}
        onClick={() => {
          pages.setIndex(pages.index - 1)
        }}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </IconButton>
      <IconButton
        label={intl.formatMessage({ id: 'table.pages.next' })}
        data-testid={`${testId}-page-next`}
        className="size-11 md:size-8"
        disabled={pages.index >= pages.count - 1}
        onClick={() => {
          pages.setIndex(pages.index + 1)
        }}
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </IconButton>
    </nav>
  )
}
