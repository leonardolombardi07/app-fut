import { type SubjectKey } from '@repo/domain'
import { use, useEffect, useSyncExternalStore, type FulfilledReactPromise } from 'react'
import { hold, onStore, open, stateOf, type SubjectState } from './store'

/*
 * Readiness per subject (docs/design/data-loading.md section 4, "In the
 * browser"): a screen waits for the subjects it opens, not for every list.
 * Beside `../ready.ts` until screens move over, when this takes its name.
 */

/** A subject could not be read: what an error boundary shows as a way to try again. */
export class SubjectLoadFailed extends Error {
  /** `cause` is what the ask failed with: `isLoadFailure` reads it to tell a lost connection from a bug. */
  constructor(
    readonly subject: SubjectKey,
    cause: unknown,
  ) {
    super(`Could not load ${subject}`, { cause })
    this.name = 'SubjectLoadFailed'
  }
}

const settled: FulfilledReactPromise<void> = Object.assign(Promise.resolve(), {
  status: 'fulfilled' as const,
  value: undefined,
})

/*
 * One wait per subject, so every reader suspends on the same promise; a failed
 * one is kept, as `../ready.ts` explains, and trying again reloads the page.
 */
const waits = new Map<SubjectKey, Promise<void> | FulfilledReactPromise<void>>()

function isSettled(state: SubjectState): boolean {
  return state.kind === 'ready' || state.kind === 'missing'
}

function arrival(key: SubjectKey): Promise<void> | FulfilledReactPromise<void> {
  open(key)
  const known = waits.get(key)
  if (known !== undefined) return known
  if (isSettled(stateOf(key))) {
    waits.set(key, settled)
    return settled
  }
  const wait = new Promise<void>((resolve, reject) => {
    const stop = onStore(() => {
      const state = stateOf(key)
      if (isSettled(state)) {
        stop()
        resolve()
      } else if (state.kind === 'failed') {
        stop()
        reject(new SubjectLoadFailed(key, state.error))
      }
    })
  })
  waits.set(key, wait)
  return wait
}

/**
 * Hold the subjects while mounted, without waiting for them: they are asked,
 * and kept up to date, while what is already held shows. One effect for all,
 * keyed by the list.
 */
export function useHolding(keys: readonly SubjectKey[]): void {
  const joined = keys.join(' ')
  useEffect(() => {
    const stops = joined === '' ? [] : joined.split(' ').map((key) => hold(key))
    return function letGo() {
      for (const stop of stops) stop()
    }
  }, [joined])
}

/**
 * Suspend until every subject named has arrived, and hold them while
 * mounted. A missing subject counts as arrived: read `useSubject` to tell.
 */
export function useReady(...keys: readonly SubjectKey[]): void {
  useHolding(keys)
  /*
   * Open every subject before waiting on any: `use` stops at the first that
   * has not arrived, so opening inside the loop asked a list of days one
   * after another (the caixa's six past peladas, a round trip each).
   */
  const arrivals = keys.map(arrival)
  for (const wait of arrivals) use(wait)
}

/** A subject's state without suspending, held while mounted. */
export function useSubject(key: SubjectKey): SubjectState {
  useHolding([key])
  open(key)
  return useSyncExternalStore(
    onStore,
    () => stateOf(key),
    () => stateOf(key),
  )
}
