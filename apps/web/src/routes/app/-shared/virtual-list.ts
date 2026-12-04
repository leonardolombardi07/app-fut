import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
  observeWindowOffset,
  observeWindowRect,
  windowScroll,
  type VirtualItem,
} from '@tanstack/react-virtual'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/*
 * A long list or card grid draws only the rows near what is on screen. It
 * scrolls with whatever scrolls it: the window for a screen, the body of a
 * side panel, a sheet or a panel opened full screen, found from the list
 * itself. The list stays one real <ul> or <ol> of its real items, so its
 * classes, its responsive columns and its semantics do not change: the rows
 * not drawn are padding above and below, set on the element because it is a
 * measurement. Columns are read from the grid the CSS lays out, never
 * repeated in code.
 */

/** Rows drawn beyond each edge, so a fast scroll or a Tab to the next card meets one. */
const overscan = 2

/** Where a list was, by its key, so going back lands on the same cards. */
const snapshots = new Map<string, { lanes: number; items: VirtualItem[] }>()

type Scroller = { kind: 'window' } | { kind: 'element'; element: HTMLElement }

type Layout = {
  /** Cards per row, as the grid lays them out. */
  lanes: number
  /** Pixels between rows. */
  gap: number
  /** Where the list starts inside what scrolls it. */
  margin: number
}

/** What is drawn: items `start` to `end` (exclusive), and the room of the rest. */
type Drawn = { start: number; end: number; before: number; after: number }

type Handle = {
  core: Virtualizer<Window, Element> | Virtualizer<HTMLElement, Element>
  update: (count: number, estimate: number, layout: Layout) => void
}

/**
 * The nearest ancestor that scrolls the list vertically, else the window. An
 * ancestor that only scrolls sideways also computes `overflow-y: auto`, so it
 * must actually overflow: call this with the list already as tall as its rows.
 */
function scrollerOf(element: HTMLElement): Scroller {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) {
      return { kind: 'element', element: node }
    }
  }
  return { kind: 'window' }
}

function layoutOf(list: HTMLElement, scroller: Scroller): Layout {
  const style = getComputedStyle(list)
  const lanes =
    style.display === 'grid' ? style.gridTemplateColumns.split(' ').filter(Boolean).length : 1
  const gap =
    style.display === 'grid' || style.display === 'flex' ? Number.parseFloat(style.rowGap) : 0
  const top = list.getBoundingClientRect().top
  const margin =
    scroller.kind === 'window'
      ? top + window.scrollY
      : top -
        scroller.element.getBoundingClientRect().top -
        scroller.element.clientTop +
        scroller.element.scrollTop
  return {
    lanes: Math.max(1, lanes),
    gap: Number.isFinite(gap) ? gap : 0,
    margin: Math.round(margin),
  }
}

function sameLayout(a: Layout, b: Layout): boolean {
  return a.lanes === b.lanes && a.gap === b.gap && Math.abs(a.margin - b.margin) < 1
}

function drawnOf(handle: Handle, count: number, lanes: number): Drawn {
  const rows = handle.core.getVirtualItems()
  const first = rows[0]
  const last = rows[rows.length - 1]
  if (first === undefined || last === undefined) return { start: 0, end: 0, before: 0, after: 0 }
  const margin = handle.core.options.scrollMargin
  const total = handle.core.getTotalSize()
  /*
   * A list wholly off screen draws nothing, not its overscan: a page of
   * sections would otherwise draw a few rows of each one far below.
   */
  const offset = handle.core.scrollOffset ?? 0
  const height = handle.core.scrollRect?.height ?? 0
  const slack = height / 2
  if (first.start > offset + height + slack) return { start: 0, end: 0, before: 0, after: total }
  if (last.end < offset - slack) return { start: count, end: count, before: total, after: 0 }
  return {
    start: first.index * lanes,
    end: Math.min(count, (last.index + 1) * lanes),
    before: Math.max(0, first.start - margin),
    after: Math.max(0, total - (last.end - margin)),
  }
}

function sameDrawn(a: Drawn, b: Drawn): boolean {
  return a.start === b.start && a.end === b.end && a.before === b.before && a.after === b.after
}

function create(
  scroller: Scroller,
  onChange: () => void,
  initial: VirtualItem[] | undefined,
): Handle {
  const shared = {
    estimateSize: () => 0,
    overscan,
    count: 0,
    onChange,
    ...(initial === undefined ? {} : { initialMeasurementsCache: initial }),
  }
  if (scroller.kind === 'window') {
    const options = {
      ...shared,
      getScrollElement: () => window,
      observeElementRect: observeWindowRect,
      observeElementOffset: observeWindowOffset,
      scrollToFn: windowScroll,
      initialOffset: () => window.scrollY,
    }
    const core = new Virtualizer<Window, Element>(options)
    return {
      core,
      update(count, estimate, layout) {
        core.setOptions({
          ...options,
          count: Math.ceil(count / layout.lanes),
          estimateSize: () => estimate,
          gap: layout.gap,
          scrollMargin: layout.margin,
        })
      },
    }
  }
  const { element } = scroller
  const options = {
    ...shared,
    getScrollElement: () => element,
    observeElementRect,
    observeElementOffset,
    scrollToFn: elementScroll,
    initialOffset: () => element.scrollTop,
  }
  const core = new Virtualizer<HTMLElement, Element>(options)
  return {
    core,
    update(count, estimate, layout) {
      core.setOptions({
        ...options,
        count: Math.ceil(count / layout.lanes),
        estimateSize: () => estimate,
        gap: layout.gap,
        scrollMargin: layout.margin,
      })
    },
  }
}

/**
 * Windows a list of `count` items. Give `ref` to the <ul> or <ol> and draw
 * only items `start` to `end`, in order, as its direct children. `estimate`
 * is a row's usual height in pixels; rows are measured once drawn. A list
 * with a `cacheKey` comes back where it was after navigating away and back.
 *
 * Nothing is drawn until the list is in the page and measured, which happens
 * before the first paint: cards drawn on a guess would be thrown away.
 */
export function useVirtualList({
  count,
  estimate,
  cacheKey,
}: {
  count: number
  estimate: number
  cacheKey?: string
}): { ref: (element: HTMLElement | null) => void; start: number; end: number } {
  const [list, setList] = useState<HTMLElement | null>(null)
  const [layout, setLayout] = useState<Layout>()
  const [drawn, setDrawn] = useState<Drawn>()
  const handle = useRef<Handle>(undefined)
  const lanes = layout?.lanes ?? 1

  /* What the core's callbacks read: it calls them from scroll and resize events. */
  const latest = useRef({ count, lanes, estimate })
  useLayoutEffect(() => {
    latest.current = { count, lanes, estimate }
  })
  /* What had focus inside the list, so focus is not dropped when that card scrolls away. */
  const focused = useRef<Element>(undefined)
  const listOf = useRef<HTMLElement>(undefined)
  /*
   * The first card of each drawn row, by row, and what watches its size:
   * cards in a row stretch to its height, so one card measures the row.
   */
  const rowOf = useRef(new Map<Element, number>())
  const sizes = useRef<ResizeObserver>(undefined)
  const scrolledBy = useRef<Scroller>(undefined)

  const sync = useCallback(() => {
    const current = handle.current
    if (current === undefined) return
    /* Before the drawn rows change, note what has focus inside the list, in case its card goes. */
    const active = document.activeElement
    const holder = listOf.current
    focused.current =
      active !== null && holder !== undefined && active !== holder && holder.contains(active)
        ? active
        : undefined
    const next = drawnOf(current, latest.current.count, latest.current.lanes)
    setDrawn((previous) => (previous !== undefined && sameDrawn(previous, next) ? previous : next))
  }, [])

  /* The scroller is found once the list is in the page, and the core made for it. */
  useLayoutEffect(() => {
    if (list === null) return
    /* As tall as its rows would be, so whatever scrolls it overflows. */
    list.style.paddingBottom = `${String(latest.current.count * latest.current.estimate)}px`
    const scroller = scrollerOf(list)
    const first = layoutOf(list, scroller)
    const saved = cacheKey === undefined ? undefined : snapshots.get(cacheKey)
    const current = create(scroller, sync, saved?.lanes === first.lanes ? saved.items : undefined)
    handle.current = current
    scrolledBy.current = scroller
    listOf.current = list
    latest.current.lanes = first.lanes
    current.update(latest.current.count, latest.current.estimate, first)
    setLayout(first)
    /*
     * Until its rows are drawn the list takes its whole estimated height, so
     * a list below it, measured next in this same pass, starts where it will.
     */
    list.style.paddingTop = '0px'
    list.style.paddingBottom = `${String(current.core.getTotalSize())}px`

    /* A row's later changes of size, seen after layout. */
    const rows = rowOf.current
    rows.clear()
    const watcher = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const row = rows.get(entry.target)
        const height = entry.borderBoxSize[0]?.blockSize
        if (row === undefined || height === undefined || !entry.target.isConnected) continue
        current.core.resizeItem(row, height)
      }
    })
    sizes.current = watcher
    const unmount = current.core._didMount()
    current.core._willUpdate()
    sync()

    /* Columns, gaps and where the list starts change with the room it gets and what sits above it. */
    function relayout() {
      if (list === null) return
      const next = layoutOf(list, scroller)
      setLayout((previous) =>
        previous !== undefined && sameLayout(previous, next) ? previous : next,
      )
    }
    const observer = new ResizeObserver(relayout)
    /*
     * Whatever grows above the list (another list filling in, a toolbar
     * wrapping) grows one of its ancestors: watching them catches it. The
     * page's own frame can keep the viewport's height, so it is not enough.
     */
    const top = scroller.kind === 'window' ? document.body : scroller.element
    for (
      let node: HTMLElement | null = list;
      node !== null && node !== top;
      node = node.parentElement
    ) {
      observer.observe(node)
    }

    return () => {
      observer.disconnect()
      watcher.disconnect()
      rows.clear()
      if (cacheKey !== undefined) {
        snapshots.set(cacheKey, { lanes: latest.current.lanes, items: current.core.takeSnapshot() })
      }
      unmount()
      handle.current = undefined
      scrolledBy.current = undefined
      listOf.current = undefined
    }
  }, [list, cacheKey, sync])

  /* New items, a new estimate or a new layout: tell the core, then draw again. */
  const lanesMeasured = useRef<number>(undefined)
  useLayoutEffect(() => {
    const current = handle.current
    if (current === undefined || layout === undefined) return
    /* Other columns make other rows: the heights measured for the old ones no longer apply. */
    if (lanesMeasured.current !== undefined && lanesMeasured.current !== layout.lanes) {
      current.core.itemSizeCache = new Map()
      for (const child of rowOf.current.keys()) sizes.current?.unobserve(child)
      rowOf.current.clear()
    }
    lanesMeasured.current = layout.lanes
    current.update(count, estimate, layout)
    current.core._willUpdate()
    sync()
  }, [count, estimate, layout, sync])

  /*
   * The padding stands for the rows not drawn. A row new to the page is
   * measured now, by its first card (cards in a row stretch to its height),
   * so the page settles before it is painted; then its size is watched.
   */
  useLayoutEffect(() => {
    const watcher = sizes.current
    const current = handle.current
    const scroller = scrolledBy.current
    if (list === null || watcher === undefined || current === undefined || drawn === undefined) {
      return
    }
    if (scroller === undefined) return
    /*
     * A focused card scrolled out of the drawn rows: the list takes focus
     * (before measuring, which moves on to new rows), so
     * the next Tab goes on from the cards on screen, not from the page's top.
     */
    const had = focused.current
    if (had !== undefined && !had.isConnected && document.activeElement === document.body) {
      focused.current = undefined
      list.tabIndex = -1
      list.focus({ preventScroll: true })
    }
    list.style.paddingTop = `${String(drawn.before)}px`
    list.style.paddingBottom = `${String(drawn.after)}px`
    const rows = rowOf.current
    const firsts = new Set<Element>()
    const fresh: [Element, number][] = []
    const children = list.children
    for (let index = 0; index < children.length; index += lanes) {
      const child = children[index]
      if (child === undefined) continue
      const row = Math.floor((drawn.start + index) / lanes)
      firsts.add(child)
      if (rows.get(child) !== row) {
        rows.set(child, row)
        watcher.observe(child)
        fresh.push([child, row])
      }
    }
    /* All reads after all writes: one layout for the whole pass. */
    const heights = fresh.map(([child, row]): [number, number] => [
      row,
      child.getBoundingClientRect().height,
    ])
    const next = layoutOf(list, scroller)
    for (const [row, height] of heights) current.core.resizeItem(row, height)
    if (layout !== undefined && !sameLayout(layout, next)) setLayout(next)
    for (const child of rows.keys()) {
      if (firsts.has(child)) continue
      rows.delete(child)
      watcher.unobserve(child)
    }
  })

  return {
    ref: setList,
    start: drawn?.start ?? 0,
    end: Math.min(count, drawn?.end ?? 0),
  }
}
