import { createApiClient, type ApiClientOptions } from '@repo/api-client'
import { type FileStore } from '@repo/rules'
import { z } from 'zod'
import { bookingsShown, erasuresShown } from '@/lib/unfinished'
import { newCommandId, newId } from './clock'
import { currentPlayerId } from './persona'
import { prototypeEnabled } from './prototype'
import { sendDirect } from './direct-upload'
import { apiFetch } from './real-api'
import { publishSignal } from './signals'

/*
 * In the prototype a service worker answers the contract's paths from browser
 * storage; with `VITE_PROTOTYPE=0` the client calls the real API through
 * `apiFetch`.
 */

const storageKey = 'mock:db:v20'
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
  /* Loaded on demand; a build with the prototype off drops it (`ensureBackend`). */
  const [{ setupWorker }, mocks, rules, { resizePhoto }] = await Promise.all([
    import('msw/browser'),
    import('@repo/mocks'),
    import('@repo/rules'),
    import('./resize-photo'),
  ])
  const db = rules.createDb({
    seed: () => mocks.createSeed(new Date()),
    storage: {
      load: () => window.localStorage.getItem(storageKey),
      save(blob) {
        window.localStorage.setItem(storageKey, blob)
      },
    },
  })
  const backend = rules.createMockBackend({
    db,
    now: () => new Date(),
    newId,
    signals: { publish: publishSignal },
    /* The prototype pretends what only a provider can check; the real API refuses it. */
    simulatedChecks: true,
    /* The areas it shows are open, so the screens and the commands stay in step. */
    /* The prototype writes what a ranked vote is counted with (decision 68): it never rolls back. */
    open: { bookings: bookingsShown, erasures: erasuresShown, voiceCount: true },
    files: withSeedPhotos(
      indexedDbFiles(),
      (id) => mocks.seedPhotoPath(id) ?? mocks.seedMediaPath(id),
    ),
    /* Subjects and versions as the API keeps them; each tab is its own epoch, so a reload reads whole. */
    subjectLog: rules.createSubjectLog(newId()),
    /*
     * Each command's reads against what it declares (`commandScopes`, C22.8),
     * as the API watches them: observing, told in the console.
     */
    scopeGuard: {
      mode: 'observe',
      outside(read) {
        console.error('scope.outside', read)
      },
    },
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

/** Safe to call many times. */
export function ensureBackend(): Promise<void> {
  /*
   * The flag is read as the literal the build replaces, not as
   * `prototypeEnabled`: only then does a real build drop `startMockServer`,
   * and with it the chunks of the mock server and its seed, which holds the
   * real group's data. Through the imported constant they stayed in the
   * output, served to anyone who guessed the address.
   */
  if (import.meta.env.VITE_PROTOTYPE === '0') return Promise.resolve()
  starting ??= startMockServer()
  return starting
}

/** How this client reaches the API: the commands here, the named queries in `named-query.ts`. */
export const apiOptions: ApiClientOptions = prototypeEnabled
  ? { actor: currentPlayerId, newCommandId }
  : {
      /* The real API takes the actor from the session cookie and from nothing else. */
      actor: () => undefined,
      newCommandId,
      /* The client only ever asks for a path. */
      fetch: (input, init) =>
        apiFetch(typeof input === 'string' ? input : new Request(input).url, init),
      sendDirect,
    }

export const api = createApiClient(apiOptions)

/**
 * The next load reseeds. What the subject layer keeps goes too (the files of
 * rows in the origin's private file system and the outbox): kept from the old
 * data, it would be read "since" against the new data and show less than
 * there is.
 */
export function resetMockData(): void {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('mock:')) window.localStorage.removeItem(key)
  }
  window.indexedDB.deleteDatabase(filesDatabase)
  void import('./subjects/store')
    .then(({ forgetEverything }) => forgetEverything())
    .finally(() => {
      window.location.reload()
    })
}
