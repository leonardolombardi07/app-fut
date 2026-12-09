import {
  useVirtualizer,
  useWindowVirtualizer,
  type VirtualItem,
  type Virtualizer,
} from '@tanstack/react-virtual'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { cn } from '@/lib/cn'
import { shellScroller } from '../../-shared/page-scroll'

/*
 * A grid of cards drawn only near what is in view, for a list read page by
 * page. Rows of as many cards as the grid has columns are what is windowed;
 * the rows not drawn are a spacer above and one below, so the grid keeps its
 * plain flow layout. What scrolls is the page's own scroller: the shell's
 * column from tablet width up, the document on a phone.
 *
 * Left out of React Compiler (`use no memo`): the virtualizer keeps its
 * identity while what it answers changes, so a memoized read would be stale.
 */

/** Rows drawn above and below the view, so a fast scroll or a Tab meets a card. */
const overscan = 3

/** A card's height before it is measured, gap included. */
const estimate = 300

/** What is drawn on the server and the first paint, before the scroller is measured. */
const firstPaint = { width: 0, height: 960 }

/** Container widths (px) from which the grid has two and three columns: `@2xl` and `@6xl`. */
const twoColumns = 672
const threeColumns = 1152

function columnsFor(width: number): number {
  if (width >= threeColumns) return 3
  if (width >= twoColumns) return 2
  return 1
}

/** The shell's column while it scrolls, else `null`: the document scrolls. */
function useScroller(): HTMLElement | null {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('resize', changed)
      return () => {
        window.removeEventListener('resize', changed)
      }
    },
    () => shellScroller() ?? null,
    () => null,
  )
}

export function WindowedGrid<Item>({
  items,
  keyOf,
  render,
  total,
  onNearEnd,
  className,
  testId,
  label,
}: {
  items: readonly Item[]
  keyOf: (item: Item) => string
  render: (item: Item) => ReactNode
  /** How many there are in all; `undefined` while more pages may come. */
  total: number | undefined
  /** Called when the last rows come into view. */
  onNearEnd: () => void
  className?: string
  testId?: string
  label?: string
}) {
  'use no memo'
  const list = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(1)
  useLayoutEffect(() => {
    const element = list.current
    if (element === null) return
    const observer = new ResizeObserver(() => {
      setColumns(columnsFor(element.clientWidth))
    })
    observer.observe(element)
    setColumns(columnsFor(element.clientWidth))
    return () => {
      observer.disconnect()
    }
  }, [])
  const scroller = useScroller()
  const rows: Item[][] = []
  for (let start = 0; start < items.length; start += columns) {
    rows.push(items.slice(start, start + columns))
  }
  const props = { rows, columns, list, keyOf, render, total, onNearEnd }
  return (
    <div
      ref={list}
      role="list"
      aria-label={label}
      data-testid={testId}
      className={cn('flex flex-col', className)}
    >
      {/* Which scroller is measured changes at tablet width: a new virtualizer for each. */}
      {scroller === null ? (
        <PageRows key="page" {...props} />
      ) : (
        <ColumnRows key="column" scroller={scroller} {...props} />
      )}
    </div>
  )
}

type RowsProps<Item> = {
  rows: readonly (readonly Item[])[]
  columns: number
  list: RefObject<HTMLDivElement | null>
  keyOf: (item: Item) => string
  render: (item: Item) => ReactNode
  total: number | undefined
  onNearEnd: () => void
}

function PageRows<Item>(props: RowsProps<Item>) {
  'use no memo'
  const margin = useMargin(props.list, null)
  const virtualizer = useWindowVirtualizer({
    count: props.rows.length,
    estimateSize: () => estimate,
    overscan,
    scrollMargin: margin,
    initialRect: firstPaint,
    /* Rows are measured during scrolling; React 19 warns about a synchronous flush there. */
    useFlushSync: false,
  })
  return <Rows virtualizer={virtualizer} margin={margin} {...props} />
}

function ColumnRows<Item>({ scroller, ...props }: RowsProps<Item> & { scroller: HTMLElement }) {
  'use no memo'
  const margin = useMargin(props.list, scroller)
  const virtualizer = useVirtualizer({
    count: props.rows.length,
    getScrollElement: () => scroller,
    estimateSize: () => estimate,
    overscan,
    scrollMargin: margin,
    initialRect: firstPaint,
    /* Rows are measured during scrolling; React 19 warns about a synchronous flush there. */
    useFlushSync: false,
  })
  return <Rows virtualizer={virtualizer} margin={margin} {...props} />
}

/**
 * Where the list starts in what scrolls: what stands above it (invitations,
 * the viewer's own post, the chips) changes height, so it is measured again
 * whenever the page around it does.
 */
function useMargin(
  list: RefObject<HTMLDivElement | null>,
  scroller: HTMLElement | null,
): number {
  const [margin, setMargin] = useState(0)
  useLayoutEffect(() => {
    const element = list.current
    if (element === null) return
    function measure() {
      if (element === null) return
      const top = element.getBoundingClientRect().top
      setMargin(
        Math.round(
          scroller === null
            ? top + window.scrollY
            : top - scroller.getBoundingClientRect().top + scroller.scrollTop,
        ),
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    const around = element.parentElement
    if (around !== null) observer.observe(around)
    return () => {
      observer.disconnect()
    }
  }, [list, scroller])
  return margin
}

function Rows<Item, Scroller extends Element | Window>({
  virtualizer,
  margin,
  rows,
  columns,
  keyOf,
  render,
  total,
  onNearEnd,
}: RowsProps<Item> & { virtualizer: Virtualizer<Scroller, Element>; margin: number }) {
  'use no memo'
  const drawn: VirtualItem[] = virtualizer.getVirtualItems()
  const first = drawn[0]
  const last = drawn[drawn.length - 1]
  const before = first === undefined ? 0 : first.start - margin
  const after = last === undefined ? 0 : virtualizer.getTotalSize() - last.end

  const lastIndex = last?.index ?? -1
  const near = lastIndex >= rows.length - 2
  useEffect(() => {
    if (near) onNearEnd()
  }, [near, rows.length, onNearEnd])

  return (
    <>
      <Spacer height={before} />
      {drawn.map((row) => (
        <div
          key={row.key}
          ref={virtualizer.measureElement}
          data-index={row.index}
          role="none"
          className={cn(
            'grid gap-4 pb-4',
            columns === 3 ? 'grid-cols-3' : columns === 2 ? 'grid-cols-2' : 'grid-cols-1',
          )}
        >
          {(rows[row.index] ?? []).map((item, column) => (
            <div
              key={keyOf(item)}
              role="listitem"
              aria-posinset={row.index * columns + column + 1}
              aria-setsize={total ?? -1}
            >
              {render(item)}
            </div>
          ))}
        </div>
      ))}
      <Spacer height={after} />
    </>
  )
}

/** Its height is set on the element, not as a class: it is a measurement. */
function Spacer({ height }: { height: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.style.height = `${String(Math.max(0, height))}px`
  }, [height])
  return <div ref={ref} aria-hidden="true" role="none" />
}
