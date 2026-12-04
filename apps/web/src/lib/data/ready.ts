import { type ResourceName } from '@repo/domain'
import { use, useEffect, useState, type FulfilledReactPromise } from 'react'
import { collections, preloadAll } from './collections'

export type DataState = 'loading' | 'ready' | 'failed'

/**
 * Whether all of the app's data has arrived. `DataGate` renders only when it
 * is `ready`, so "still loading" is never mistaken for "does not exist".
 */
export function useDataState(): DataState {
  const [state, setState] = useState<DataState>('loading')
  useEffect(() => {
    let cancelled = false
    preloadAll().then(
      () => {
        if (!cancelled) setState('ready')
      },
      () => {
        if (!cancelled) setState('failed')
      },
    )
    return function cancel() {
      cancelled = true
    }
  }, [])
  return state
}

/** A resource could not be loaded: what an error boundary shows as a way to try again. */
export class DataLoadFailed extends Error {
  constructor(readonly resource: ResourceName) {
    super(`Could not load ${resource}`)
    this.name = 'DataLoadFailed'
  }
}

/** What `use` reads at once, without suspending: a resource that has already arrived. */
const arrived: FulfilledReactPromise<void> = Object.assign(Promise.resolve(), {
  status: 'fulfilled' as const,
  value: undefined,
})

/*
 * One wait per resource, so every reader suspends on the same promise. React
 * marks a pending one fulfilled when it settles, so later reads do not wait.
 */
const waits = new Map<ResourceName, Promise<void> | FulfilledReactPromise<void>>()

function arrival(name: ResourceName): Promise<void> | FulfilledReactPromise<void> {
  const known = waits.get(name)
  if (known) return known
  const collection = collections()[name]
  const wait = collection.isReady()
    ? arrived
    : collection.preload().catch(() => {
        throw new DataLoadFailed(name)
      })
  waits.set(name, wait)
  return wait
}

/**
 * Suspends the caller until the named resources have their first rows, so a
 * screen renders as soon as its own reads are in, behind the nearest Suspense
 * boundary's skeleton, and never reads "still loading" as "does not exist".
 * Every read hook of the data layer calls it with what it reads. Throws
 * `DataLoadFailed` to the nearest error boundary when one cannot be loaded.
 */
export function useReady(...names: readonly ResourceName[]): void {
  /*
   * `use` for every name, ready or not: React matches the waits of a render it
   * resumes by their order, so skipping one would hand the next its result.
   */
  for (const name of names) use(arrival(name))
}
