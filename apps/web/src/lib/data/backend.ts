import { createApiClient } from '@repo/api-client'
import { newId } from './clock'
import { currentPlayerId } from './persona'
import { prototypeEnabled } from './prototype'

/*
 * The API the app talks to. While there is no real backend, a mock server runs
 * inside the page: a service worker answers the contract's HTTP paths from data
 * kept in browser storage. The app itself only ever uses the typed client.
 */

const storageKey = 'mock:db:v3'

let starting: Promise<void> | undefined

async function startMockServer(): Promise<void> {
  /* Loaded on demand, so a build with the prototype off ships none of this. */
  const [{ setupWorker }, mocks] = await Promise.all([import('msw/browser'), import('@repo/mocks')])
  const db = mocks.createDb({
    seed: () => mocks.createSeed(new Date()),
    storage: {
      load: () => window.localStorage.getItem(storageKey),
      save(blob) {
        window.localStorage.setItem(storageKey, blob)
      },
    },
  })
  const backend = mocks.createMockBackend({ db, now: () => new Date(), newId })
  const worker = setupWorker(
    ...mocks.createHttpHandlers(backend, {
      /* Set `mock:latency` in browser storage to feel a slow network. */
      latency: () => Number(window.localStorage.getItem('mock:latency') ?? 0),
    }),
  )
  await worker.start({ quiet: true })
}

/** Resolves once requests to the API will be answered. Safe to call many times. */
export function ensureBackend(): Promise<void> {
  if (!prototypeEnabled) return Promise.resolve()
  starting ??= startMockServer()
  return starting
}

export const api = createApiClient({
  actor: currentPlayerId,
  newCommandId: newId,
})

/** Drop all mock data; the next load reseeds. Used by the dev screen. */
export function resetMockData(): void {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('mock:')) window.localStorage.removeItem(key)
  }
  window.location.reload()
}
