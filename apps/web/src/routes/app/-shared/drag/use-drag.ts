import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

/*
 * Drag with Pointer Events, so mouse, pen and finger share one path (HTML5 drag
 * and drop does not work reliably on touch screens). It is only ever a
 * shortcut: every drop has a tap and keyboard equivalent.
 *
 * - A mouse or pen drags from anywhere on the element once it has moved a
 *   little. A finger holds still for a moment first, so a swipe still scrolls.
 * - `[data-no-drag]` inside a draggable is left alone.
 * - Near an edge, the window and the `[data-scroll-x]` and `[data-scroll-y]`
 *   boxes under the pointer scroll along.
 * - Never move the pressed element in the DOM while dragging: a finger's
 *   events follow that node.
 */

const slop = 5
const holdFor = 220
const holdSlop = 9
const edge = 56
const scrollStep = 14

export type Point = { x: number; y: number }

type Dragging<Item, Drop> = { item: Item; drop: Drop | undefined }

export type Drag<Item, Drop> = {
  /** What is in hand and where it would land. */
  active: Dragging<Item, Drop> | undefined
  /** Attach to the element that follows the pointer. */
  ghostRef: (element: HTMLElement | null) => void
  /** Attach to a draggable's `onPointerDown`. */
  press: (event: ReactPointerEvent<HTMLElement>, item: Item) => void
}

function edgeStep(value: number, from: number, to: number): number {
  return value < from + edge ? -scrollStep : value > to - edge ? scrollStep : 0
}

/**
 * `page` is whether the window may scroll: not while a drag that began at an
 * edge (in a bar pinned to the top, say) is still there.
 */
function scrollNearEdges(point: Point, page: boolean): void {
  const under = document.elementFromPoint(point.x, point.y)
  const sideways = under?.closest<HTMLElement>('[data-scroll-x]')
  if (sideways) {
    const box = sideways.getBoundingClientRect()
    const left = edgeStep(point.x, box.left, box.right)
    if (left !== 0) sideways.scrollBy({ left, behavior: 'instant' })
  }
  const upDown = under?.closest<HTMLElement>('[data-scroll-y]')
  if (upDown && upDown.scrollHeight > upDown.clientHeight) {
    const box = upDown.getBoundingClientRect()
    const top = edgeStep(point.y, box.top, box.bottom)
    if (top !== 0) upDown.scrollBy({ top, behavior: 'instant' })
  }
  if (!page) return
  const top = edgeStep(point.y, 0, window.innerHeight)
  if (top !== 0) window.scrollBy({ top, behavior: 'instant' })
}

export function useDrag<Item, Drop extends object>(options: {
  /** Where `item` would land at `point`. Read off the DOM as it is now. */
  locate: (item: Item, point: Point) => Drop | undefined
  onDrop: (item: Item, drop: Drop) => void
}): Drag<Item, Drop> {
  const [active, setActive] = useState<Dragging<Item, Drop>>()
  const latest = useRef(options)
  const ghost = useRef<HTMLElement | null>(null)
  const point = useRef<Point>({ x: 0, y: 0 })
  /* Where in the element it was grabbed. */
  const grab = useRef<Point>({ x: 0, y: 0 })
  const dragging = useRef(false)
  const release = useRef<() => void>(undefined)

  useEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    /*
     * A browser decides whether a touch scrolls on its first move, so this has
     * to be listening before the finger lands, not from when the drag begins.
     */
    function holdPage(event: TouchEvent): void {
      if (dragging.current && event.cancelable) event.preventDefault()
    }
    window.addEventListener('touchmove', holdPage, { passive: false })
    return function unmount() {
      window.removeEventListener('touchmove', holdPage)
      release.current?.()
    }
  }, [])

  /*
   * The ghost follows the pointer, so its position cannot be a class. It is
   * written to the element directly, which also spares a render per move.
   */
  function placeGhost(): void {
    const element = ghost.current
    if (!element) return
    const x = point.current.x - Math.min(grab.current.x, element.offsetWidth - 8)
    const y = point.current.y - Math.min(grab.current.y, element.offsetHeight - 8)
    element.style.setProperty('transform', `translate(${x}px, ${y}px)`)
  }

  function ghostRef(element: HTMLElement | null): void {
    ghost.current = element
    placeGhost()
  }

  function press(event: ReactPointerEvent<HTMLElement>, item: Item): void {
    if (event.button !== 0 || !(event.target instanceof Element)) return
    /* A menu in a portal bubbles through React to the card that opened it. */
    if (!event.currentTarget.contains(event.target)) return
    if (event.target.closest('[data-no-drag]') !== null) return
    /* Only the innermost draggable takes the press. */
    event.stopPropagation()
    release.current?.()

    const { pointerId } = event
    const touch = event.pointerType === 'touch'
    const origin: Point = { x: event.clientX, y: event.clientY }
    const box = event.currentTarget.getBoundingClientRect()
    grab.current = { x: origin.x - box.left, y: origin.y - box.top }
    point.current = origin
    let moved = false
    /* Picked up at the window's edge, the page waits until the pointer has left it once. */
    let clear = false
    let shown = ''
    let drop: Drop | undefined
    let frame = 0

    function locate(): void {
      drop = latest.current.locate(item, point.current)
      const key = drop === undefined ? '' : JSON.stringify(drop)
      if (key === shown) return
      shown = key
      setActive({ item, drop })
    }

    function follow(): void {
      if (moved) {
        if (!clear) clear = edgeStep(point.current.y, 0, window.innerHeight) === 0
        scrollNearEdges(point.current, clear)
        /* What is under a still pointer changes as the boxes scroll. */
        locate()
      }
      frame = window.requestAnimationFrame(follow)
    }

    function begin(): void {
      dragging.current = true
      window.getSelection()?.removeAllRanges()
      setActive({ item, drop: undefined })
      frame = window.requestAnimationFrame(follow)
    }

    function move(next: PointerEvent): void {
      if (next.pointerId !== pointerId) return
      const distance = Math.hypot(next.clientX - origin.x, next.clientY - origin.y)
      if (!dragging.current) {
        if (touch) {
          /* Moved before the hold was over: it is a scroll. */
          if (distance > holdSlop) stop()
          return
        }
        if (distance < slop) return
        begin()
      }
      point.current = { x: next.clientX, y: next.clientY }
      if (!moved && distance >= slop) moved = true
      if (!moved) return
      next.preventDefault()
      placeGhost()
      locate()
    }

    function up(next: PointerEvent): void {
      if (next.pointerId !== pointerId) return
      const dragged = dragging.current && moved
      if (dragged) {
        /* The click a browser sends after a drag is not a tap on what was under it. */
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.setTimeout(() => {
          window.removeEventListener('click', swallow, { capture: true })
        }, 0)
        locate()
      }
      const landed = dragged ? drop : undefined
      stop()
      if (landed !== undefined) latest.current.onDrop(item, landed)
    }

    function swallow(click: MouseEvent): void {
      click.preventDefault()
      click.stopPropagation()
    }

    function cancel(next: PointerEvent): void {
      if (next.pointerId === pointerId) stop()
    }

    function key(next: KeyboardEvent): void {
      if (next.key === 'Escape') stop()
    }

    function noMenu(next: Event): void {
      next.preventDefault()
    }

    function stop(): void {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('contextmenu', noMenu)
      window.cancelAnimationFrame(frame)
      window.clearTimeout(hold)
      release.current = undefined
      dragging.current = false
      setActive(undefined)
    }

    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    /* Holding a finger still would open the browser's own menu. */
    if (touch) window.addEventListener('contextmenu', noMenu)
    const hold = touch ? window.setTimeout(begin, holdFor) : undefined
    release.current = stop
  }

  return { active, ghostRef, press }
}
