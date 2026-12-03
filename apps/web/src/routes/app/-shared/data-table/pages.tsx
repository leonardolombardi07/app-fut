import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type RefObject } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { space } from '@/lib/punctuation'
import { rememberedChoice } from './remembered'

export const pageSizes = [25, 50, 100, 200] as const
export type PageSize = (typeof pageSizes)[number]

/** A group of a few dozen people fits on one page; a league's player list does not. */
const defaultSize: PageSize = 50

function isPageSize(value: number): value is PageSize {
  return pageSizes.some((size) => size === value)
}

const PageSizeSchema = z.literal(pageSizes)

/** Rows per page, remembered per table on this device. */
const usePageSize = rememberedChoice<PageSize>({
  what: 'pageSize',
  schema: PageSizeSchema,
  fallback: defaultSize,
  toStored: (size) => size,
})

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
    table,
  }: {
    resetOn: readonly unknown[]
    /** Brought back to the top when the page changes. */
    scroller?: RefObject<HTMLElement | null>
    /** Names the table, so its rows per page are remembered on this device. */
    table?: string
  },
): Pages<Row> {
  const [index, setIndexState] = useState(0)
  const [size, setSizeState] = usePageSize(table)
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
 * Right under a table: how many rows it has and which are shown, the rows
 * per page, and the way to any page, by its arrows or by typing its number.
 * A list that fits on the smallest page shows only its count. `unfiltered`,
 * when a search or filter hides some, says out of how many.
 */
export function Pager<Row>({
  pages,
  unfiltered,
  testId,
}: {
  pages: Pages<Row>
  unfiltered?: number
  testId: string
}) {
  const intl = useIntl()
  const smallest = pageSizes[0]
  if (pages.total === 0) return null
  const paged = pages.total > smallest
  const last = Math.min(pages.first + pages.size, pages.total)
  const filtered = unfiltered !== undefined && unfiltered !== pages.total
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'table.pages' })}
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-text-muted"
      data-testid={`${testId}-pager`}
    >
      <p className="px-1 tabular-nums" aria-live="polite" data-testid={`${testId}-page-range`}>
        <FormattedMessage
          id={filtered ? 'table.pages.rangeFiltered' : 'table.pages.range'}
          values={{ first: pages.first + 1, last, total: pages.total, all: unfiltered }}
        />
      </p>
      {paged ? (
        <div className="ml-auto flex items-center gap-1">
          <Menu
            trigger={
              <button
                type="button"
                data-testid={`${testId}-page-size`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 font-semibold hover:bg-surface-muted md:min-h-8"
              >
                {/* Only the number on a phone, so the count and the arrows share one line. */}
                {intl.formatNumber(pages.size)}
                <span className="max-sm:sr-only">
                  {space}
                  <FormattedMessage id="table.pages.perPage" />
                </span>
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
          <PageJump pages={pages} testId={testId} />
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
        </div>
      ) : null}
    </nav>
  )
}

/**
 * The page shown, as a box to type another into: it goes there on Enter or
 * on leaving the box. A number past either end goes to that end; anything
 * else puts the current page back.
 */
function PageJump<Row>({ pages, testId }: { pages: Pages<Row>; testId: string }) {
  const intl = useIntl()
  /* What is typed, while it is being typed; the current page otherwise. */
  const [draft, setDraft] = useState<string | null>(null)
  const current = String(pages.index + 1)

  function go(): void {
    if (draft === null) return
    const page = Number.parseInt(draft, 10)
    setDraft(null)
    if (Number.isFinite(page)) pages.setIndex(page - 1)
  }

  return (
    <label className="inline-flex items-center gap-1 tabular-nums">
      <input
        type="text"
        inputMode="numeric"
        enterKeyHint="go"
        aria-label={intl.formatMessage({ id: 'table.pages.jump' }, { count: pages.count })}
        data-testid={`${testId}-page-jump`}
        value={draft ?? current}
        onFocus={(event) => {
          event.currentTarget.select()
        }}
        onChange={(event) => {
          setDraft(event.currentTarget.value.replace(/\D/g, ''))
        }}
        onBlur={go}
        onKeyDown={(event) => {
          if (event.key === 'Enter') go()
          if (event.key === 'Escape') setDraft(null)
        }}
        /* 16px on phones, or iOS zooms into the box. */
        className="h-11 w-11 rounded-md border border-border bg-surface text-center text-base font-semibold text-text md:h-8 md:w-10 md:text-sm"
      />
      <span aria-hidden="true">
        <FormattedMessage id="table.pages.of" values={{ count: pages.count }} />
      </span>
    </label>
  )
}
