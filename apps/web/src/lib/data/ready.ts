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
 * A failed one is kept: React renders again after an error, and a new read
 * there would hide the failure behind a skeleton for good. Trying again
 * reloads the page (`DataBoundary`, `RouteError`).
 */
const waits = new Map<ResourceName, Promise<void> | FulfilledReactPromise<void>>()

function arrival(name: ResourceName): Promise<void> | FulfilledReactPromise<void> {
  const known = waits.get(name)
  if (known) return known
  const collection = collections()[name]
  if (collection.isReady()) {
    waits.set(name, arrived)
    return arrived
  }
  /* A read that failed while warming up is read again for its first screen. */
  const load = collection.status === 'error' ? collection.utils.refetch() : collection.preload()
  const wait = load
    .then(() => {
      /* A read again after a failure settles either way: only rows count. */
      if (collection.status !== 'ready') throw new DataLoadFailed(name)
    })
    .catch(() => {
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

/* How long the shell waits for the rest once the first read is in. */
const graceMs = 300

let grace: Promise<void> | undefined

/**
 * Holds the shell back until every read is in, or `graceMs` after the first
 * one, whichever is sooner. Reads that arrive close together then show at
 * once, as one screen: shown one by one, each arrival would render the screen
 * again for nothing, and React holds back a screen that replaces a skeleton
 * until 300 ms after the skeleton appeared. Only reads that are truly late
 * are waited for screen by screen. Failures are left to `useReady`.
 */
export function useLoadGrace(): void {
  grace ??= new Promise<void>((resolve) => {
    const loads = Object.values(collections()).map((collection) => collection.preload())
    Promise.all(loads).then(
      () => {
        resolve()
      },
      () => {
        resolve()
      },
    )
    Promise.race(loads).then(
      () => {
        setTimeout(resolve, graceMs)
      },
      () => {
        resolve()
      },
    )
  })
  use(grace)
}
