import { useVirtualizer, type VirtualItem } from '@tanstack/react-virtual'
import { useLayoutEffect, useRef, type RefObject } from 'react'

/** Rows drawn above and below the window, so a fast scroll or a Tab to the next row meets a row. */
const overscan = 12

/** Rows drawn on the server and on the first paint, before the scroller is measured. */
const firstPaint = { width: 0, height: 960 }

/**
 * Only the rows of a table body near the scroller's window are drawn; the
 * rest are a spacer row above and one below, so the table keeps its fixed
 * layout, its column group and its sticky header and names. Rows are
 * measured as drawn (wrapped names make some taller), so `estimate` only
 * places the ones not seen yet.
 */
export function useVirtualRows({
  count,
  scroller,
  estimate,
}: {
  count: number
  scroller: RefObject<HTMLElement | null>
  /** A row's usual height in pixels. */
  estimate: number
}): {
  rows: readonly VirtualItem[]
  /** Pixels of rows not drawn above the first drawn row and below the last. */
  before: number
  after: number
  /** Give every drawn row as its `ref`, with `data-index` set to its index. */
  measure: (element: Element | null) => void
} {
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller.current,
    estimateSize: () => estimate,
    overscan,
    initialRect: firstPaint,
    /* Rows are measured during scrolling; React 19 warns about a synchronous flush there. */
    useFlushSync: false,
  })
  const rows = virtualizer.getVirtualItems()
  const first = rows[0]
  const last = rows[rows.length - 1]
  return {
    rows,
    before: first?.start ?? 0,
    after: last === undefined ? 0 : virtualizer.getTotalSize() - last.end,
    measure: virtualizer.measureElement,
  }
}

/**
 * The room of the rows not drawn. Its height is set on the element, not as a
 * class: it is a measurement, like a column's dragged width.
 */
export function SpacerRow({ height, columns }: { height: number; columns: number }) {
  const ref = useRef<HTMLTableRowElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.style.height = `${String(height)}px`
  }, [height])
  if (height <= 0) return null
  return (
    <tr ref={ref} aria-hidden="true">
      <td colSpan={columns} className="p-0" />
    </tr>
  )
}
