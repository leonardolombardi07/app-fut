import { useEffect, useRef } from 'react'

const pause = 500

/**
 * For controls that save as they are used: `save` gets the last value once
 * the hand rests, or at once on leaving, so one slide is one command and one
 * step of undo.
 */
export function useSettled<Value>(save: (value: Value) => void): (value: Value) => void {
  const latest = useRef(save)
  const waiting = useRef<{ value: Value; timer: number }>(undefined)

  useEffect(() => {
    latest.current = save
  })
  useEffect(
    () =>
      function unmount() {
        if (!waiting.current) return
        window.clearTimeout(waiting.current.timer)
        latest.current(waiting.current.value)
        waiting.current = undefined
      },
    [],
  )

  return function settle(value: Value) {
    if (waiting.current) window.clearTimeout(waiting.current.timer)
    const timer = window.setTimeout(() => {
      waiting.current = undefined
      latest.current(value)
    }, pause)
    waiting.current = { value, timer }
  }
}
