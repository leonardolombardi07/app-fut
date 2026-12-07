import { createApiClient } from '@repo/api-client'
import { type FileStore } from '@repo/mocks'
import { z } from 'zod'
import { newId } from './clock'
import { currentPlayerId } from './persona'
import { prototypeEnabled } from './prototype'
import { apiFetch } from './real-api'
import { publishSignal } from './signals'

/*
 * The API the app talks to. While there is no real backend, a mock server runs
 * inside the page: a service worker answers the contract's HTTP paths from data
 * kept in browser storage. The app itself only ever uses the typed client.
 */

const storageKey = 'mock:db:v18'
const filesDatabase = 'mock-files'

let starting: Promise<void> | undefined

/** Uploaded bytes for the mock server, kept apart from the rows: local storage holds a few megabytes at most. */
function indexedDbFiles(): FileStore {
  const opened = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(filesDatabase, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('files')
    }
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB unavailable'))
    }
  })
  async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
    const database = await opened
    return new Promise<T>((resolve, reject) => {
      const request = act(database.transaction('files', mode).objectStore('files'))
      request.onsuccess = () => {
        resolve(request.result)
      }
      request.onerror = () => {
        reject(request.error ?? new Error('IndexedDB request failed'))
      }
    })
  }
  return {
    async put(id, file) {
      await run('readwrite', (store) => store.put(file, id))
    },
    async get(id) {
      const found: unknown = await run('readonly', (store) => store.get(id))
      const stored = StoredFileShape.safeParse(found)
      return stored.success ? stored.data : undefined
    },
  }
}

const StoredFileShape = z.object({ bytes: z.instanceof(ArrayBuffer), contentType: z.string() })

/**
 * The seed's photos, and its pictures of peladas, were never uploaded: their
 * bytes ship as static files. A file the store does not have is looked for
 * there, by the path the seed gives for its id.
 */
function withSeedPhotos(
  store: FileStore,
  pathOf: (photoId: string) => string | undefined,
): FileStore {
  return {
    put: store.put,
    async get(id) {
      const stored = await store.get(id)
      const path = stored === undefined ? pathOf(id) : undefined
      if (path === undefined) return stored
      const response = await fetch(path)
      const contentType = response.headers.get('content-type') ?? ''
      /* A missing file comes back as the app's own page: only an image is a photo. */
      if (!response.ok || !contentType.startsWith('image/')) return undefined
      return { bytes: await response.arrayBuffer(), contentType }
    },
  }
}

async function startMockServer(): Promise<void> {
  /* Loaded on demand, so a build with the prototype off ships none of this. */
  const [{ setupWorker }, mocks, { resizePhoto }] = await Promise.all([
    import('msw/browser'),
    import('@repo/mocks'),
    import('./resize-photo'),
  ])
  const db = mocks.createDb({
    seed: () => mocks.createSeed(new Date()),
    storage: {
      load: () => window.localStorage.getItem(storageKey),
      save(blob) {
        window.localStorage.setItem(storageKey, blob)
      },
    },
  })
  const backend = mocks.createMockBackend({
    db,
    now: () => new Date(),
    newId,
    signals: { publish: publishSignal },
    files: withSeedPhotos(
      indexedDbFiles(),
      (id) => mocks.seedPhotoPath(id) ?? mocks.seedMediaPath(id),
    ),
  })
  const worker = setupWorker(
    ...mocks.createHttpHandlers(backend, {
      /* Set `mock:latency` in browser storage to feel a slow network. */
      latency: () => Number(window.localStorage.getItem('mock:latency') ?? 0),
      resizePhoto,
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

export const api = createApiClient(
  prototypeEnabled
    ? { actor: currentPlayerId, newCommandId: newId }
    : {
        /* The real API takes the actor from the session cookie and from nothing else. */
        actor: () => undefined,
        newCommandId: newId,
        /* The client only ever asks for a path. */
        fetch: (input, init) =>
          apiFetch(typeof input === 'string' ? input : new Request(input).url, init),
      },
)

/** Drop all mock data; the next load reseeds. Used by the dev screen. */
export function resetMockData(): void {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('mock:')) window.localStorage.removeItem(key)
  }
  window.indexedDB.deleteDatabase(filesDatabase)
  window.location.reload()
}
