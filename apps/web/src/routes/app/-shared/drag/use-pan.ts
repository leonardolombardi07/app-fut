import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'

/**
 * Pan a sideways scroller with a mouse from its empty background, as on a
 * Trello board. A finger already pans by scrolling.
 */
export function usePan(): (event: ReactPointerEvent<HTMLElement>) => void {
  const release = useRef<() => void>(undefined)
  useEffect(
    () =>
      function unmount() {
        release.current?.()
      },
    [],
  )

  return function start(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return
    if (event.target.closest('[data-column], button, a, input') !== null) return
    const scroller = event.currentTarget
    let x = event.clientX

    function move(next: PointerEvent): void {
      scroller.scrollBy({ left: x - next.clientX, behavior: 'instant' })
      x = next.clientX
    }
    function stop(): void {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      release.current = undefined
    }
    event.preventDefault()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    release.current = stop
  }
}
