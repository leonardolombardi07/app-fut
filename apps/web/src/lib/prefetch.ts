import { useEffect } from 'react'

/*
 * Fetching ahead what someone will probably open next: the screens of the
 * navigation once the first one is drawn, the next pelada from the group's
 * home. It is a guess, so it waits until the browser is idle, goes one thing
 * at a time, and is skipped where bytes are dear: Save-Data, or a 2G
 * connection. A press on a link still fetches on intent (`defaultPreload`):
 * that is no guess, the bytes are about to be needed.
 */

/** The parts of the Network Information API read here; Safari and Firefox have none of it. */
type Connection = { saveData: boolean; slow: boolean }

function connectionOf(navigatorNow: Navigator): Connection | undefined {
  if (!('connection' in navigatorNow)) return undefined
  const connection: unknown = navigatorNow.connection
  if (typeof connection !== 'object' || connection === null) return undefined
  const saveData = 'saveData' in connection && connection.saveData === true
  const type = 'effectiveType' in connection ? connection.effectiveType : undefined
  return { saveData, slow: type === 'slow-2g' || type === '2g' }
}

/** Whether guessing ahead is welcome on this device and connection now. */
export function canPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false
  const connection = connectionOf(navigator)
  return connection === undefined || (!connection.saveData && !connection.slow)
}

/** Runs `task` when the browser is idle; returns how to cancel it. */
function whenIdle(task: () => void): () => void {
  /* Safari has no idle callback: a pause after the screen is drawn stands in for it. */
  if (typeof requestIdleCallback !== 'function') {
    const timer = setTimeout(task, 1500)
    return function cancel() {
      clearTimeout(timer)
    }
  }
  const handle = requestIdleCallback(task, { timeout: 5000 })
  return function cancel() {
    cancelIdleCallback(handle)
  }
}

/**
 * Fetches each of `tasks` in turn, each in an idle moment of its own, so a
 * guess never competes with what someone is doing. Stops at the first failure
 * (offline, a missing chunk): the press will try again and report it.
 */
function inTurn(tasks: readonly (() => Promise<unknown>)[]): () => void {
  let cancelled = false
  let cancelNext: (() => void) | undefined
  function step(index: number): void {
    const task = tasks[index]
    if (cancelled || task === undefined) return
    cancelNext = whenIdle(() => {
      task().then(
        () => {
          step(index + 1)
        },
        () => undefined,
      )
    })
  }
  step(0)
  return function cancel() {
    cancelled = true
    cancelNext?.()
  }
}

/**
 * Prefetches, after the screen is drawn and when the browser is idle, what
 * `tasks` fetch. `key` names the set: a new key starts over, the same key
 * fetches nothing again. Nothing at all where `canPrefetch` says no.
 */
export function useIdlePrefetch(key: string, tasks: () => readonly (() => Promise<unknown>)[]) {
  useEffect(() => {
    if (key === '' || !canPrefetch()) return undefined
    return inTurn(tasks())
    /* `tasks` is rebuilt on every render; the key says when it means something else. */
  }, [key])
}
