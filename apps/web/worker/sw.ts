import {
  type FromWorker,
  type ReleaseList,
  type Status,
  type ToWorker,
} from '../src/lib/offline/messages'

/*
 * The offline worker (docs/design/offline-day.md): it keeps the app itself on
 * the device, so a day whose rows the device holds also opens with no
 * connection. One classic script with no imports but types; the build puts
 * this release's lists in front of it and serves it as `/sw.js`
 * (`apps/web/vite/offline-worker.ts`). Registered with scope `/app` by real
 * production builds only (`src/lib/offline/register.ts`).
 *
 * The worker's code and the release it serves are two things. This script
 * replaces the one before it at once; a release is a cache of its own, and
 * the worker serves the one "in use" until a newer one, set aside whole, may
 * take over: at an open, with no other tab, nothing waiting to be sent, no
 * live day and the server in reach. So the script that runs may be newer than
 * the release it serves, and reads that release's list from its cache.
 *
 * Never kept here: anything under `/api/` but a photo by id (immutable). Rows
 * and answers belong to the device store, which reads them under `access`.
 *
 * The way back needs no help from the server's build: a server that answers
 * "not found" for this script was rolled back to a build without a worker,
 * and the worker then steps aside by itself (`stepAside`).
 */

/** Put in front of this file by the build. */
declare const __OFFLINE_LIST__: ReleaseList

/* The worker's own global, which the type library offers only as a cast. */
const worker = self as unknown as ServiceWorkerGlobalScope
const mine = __OFFLINE_LIST__

const prefix = 'offline:'
const metaCache = `${prefix}meta`
const facesCache = `${prefix}faces`
const releasePrefix = `${prefix}r:`
const stateKey = '/__offline/state'
const listKey = '/__offline/list'
const dayKey = '/__offline/day'

const photoPath = /^\/api\/v1\/photos\/[^/]+$/
/** How long the server has to answer before an open goes on with the release in use. */
const probeMs = 1500
/** How long a page's word that it is loading again stands. */
const leavingMs = 10_000
const atOnce = 6
/**
 * How long a device stays on a release its server no longer serves because
 * the outbox still holds something: time for the kept page to send it. After
 * it the worker steps aside anyway; the outbox is never this script's to touch.
 */
const holdMs = 60 * 60_000
/*
 * What the app keeps beside these caches and only this release's pages can
 * govern: the keeper's answers (`src/lib/offline/kept-answers.ts`) and the
 * device store's files (`src/lib/data/subjects/device.ts`). Named again here
 * because this script imports nothing.
 */
const keptAnswersDatabase = 'kept-answers'
const storeFilePrefixes = ['subjects-', '.ahp-']
const forgetMs = 10_000

type State = {
  inUse: string | null
  aside: string | null
  busy: boolean
  account: string | null
  /** Whether the account holds a day: the day's code is then kept. */
  day: boolean
  /** The faces to keep, as paths. */
  faces: string[]
  /** Whether the outbox holds anything, as a page last counted it. */
  owed: boolean
  /** When the server was first seen to serve no worker any more; null while it serves one. */
  gone: number | null
}

const empty: State = {
  inUse: null,
  aside: null,
  busy: false,
  account: null,
  day: false,
  faces: [],
  owed: false,
  gone: null,
}

function cacheOf(release: string): string {
  return `${releasePrefix}${release}`
}

function underApp(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/')
}

function json(value: unknown): Response {
  return new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })
}

function isState(value: unknown): value is State {
  if (typeof value !== 'object' || value === null) return false
  return (
    'inUse' in value &&
    'aside' in value &&
    'busy' in value &&
    'faces' in value &&
    Array.isArray(value.faces)
  )
}

function isList(value: unknown): value is ReleaseList {
  if (typeof value !== 'object' || value === null) return false
  return (
    'release' in value &&
    typeof value.release === 'string' &&
    'page' in value &&
    typeof value.page === 'string' &&
    'shell' in value &&
    Array.isArray(value.shell) &&
    'day' in value &&
    Array.isArray(value.day)
  )
}

async function readState(): Promise<State> {
  const kept = await (await caches.open(metaCache)).match(stateKey)
  if (kept === undefined) return { ...empty }
  const value: unknown = await kept.json().catch(() => undefined)
  return isState(value) ? { ...empty, ...value } : { ...empty }
}

/* One change of the state at a time: events interleave at every await. */
let turn: Promise<unknown> = Promise.resolve()

const stateLock = 'offline:state'

/**
 * Alone among every worker of this origin. While a new script installs, the
 * one before it is still the active worker and still hears the page: each
 * reads the state, edits and writes it back, and without this the old one's
 * write could land on the new one's and lose the release just set aside.
 */
function alone<T>(run: () => Promise<T>): Promise<T> {
  /* Declared always there; an engine without it keeps the order inside one worker. */
  if (!('locks' in worker.navigator)) return run()
  return worker.navigator.locks.request(stateLock, run)
}

function change(edit: (state: State) => void): Promise<State> {
  const next = turn.then(() =>
    alone(async () => {
      const state = await readState()
      edit(state)
      await (await caches.open(metaCache)).put(stateKey, json(state))
      return state
    }),
  )
  turn = next.catch(() => undefined)
  return next
}

async function listOf(release: string): Promise<ReleaseList | undefined> {
  if (release === mine.release) return mine
  const kept = await (await caches.open(cacheOf(release))).match(listKey)
  const value: unknown = await kept?.json().catch(() => undefined)
  return isList(value) ? value : undefined
}

async function dayKeptIn(release: string): Promise<boolean> {
  return (await (await caches.open(cacheOf(release))).match(dayKey)) !== undefined
}

/** Where the build writes its files, each named by its content. */
const assetsPrefix = '/assets/'

/**
 * One file into a cache, unless it is there. A page that answers in a file's
 * place (a server's "not found" served as 200) is refused: kept, it would be
 * run as a script.
 */
async function keepFile(cache: Cache, path: string, page: boolean): Promise<void> {
  if ((await cache.match(path)) !== undefined) return
  /* A built file's name is its content: the copy another release kept is this one. */
  if (path.startsWith(assetsPrefix)) {
    const kept = await caches.match(path)
    if (kept !== undefined) {
      await cache.put(path, kept)
      return
    }
  }
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: page ? 'reload' : 'default',
  })
  const html = (response.headers.get('content-type') ?? '').includes('text/html')
  if (!response.ok || response.redirected || html !== page) {
    throw new Error(`${path} answered ${String(response.status)}`)
  }
  await cache.put(path, response)
}

/** Every file or none: the first failure rejects, a few fetched at a time. */
async function keepFiles(cache: Cache, paths: readonly string[], page?: string): Promise<void> {
  const left = [...paths]
  async function next(): Promise<void> {
    for (let path = left.pop(); path !== undefined; path = left.pop()) {
      await keepFile(cache, path, path === page)
    }
  }
  await Promise.all(Array.from({ length: atOnce }, next))
}

/** The day's code for a release, whole; false when it could not all be fetched. */
async function keepDay(release: string): Promise<boolean> {
  if (await dayKeptIn(release)) return true
  const list = await listOf(release)
  if (list === undefined) return false
  const cache = await caches.open(cacheOf(release))
  try {
    await keepFiles(cache, list.day)
  } catch {
    return false
  }
  await cache.put(dayKey, json(true))
  return true
}

/**
 * This script's release, whole, in a cache of its own: the shell, and the
 * day's code when the device holds a day (a release may take over only if it
 * can open what the one before it could). Then it is in use if nothing was,
 * else set aside for an open.
 */
async function install(): Promise<void> {
  const cache = await caches.open(cacheOf(mine.release))
  await keepFiles(cache, [mine.page, ...mine.shell], mine.page)
  await cache.put(listKey, json(mine))
  const before = await readState()
  const dayHeld = before.day || (before.inUse !== null && (await dayKeptIn(before.inUse)))
  if (dayHeld && !(await keepDay(mine.release))) throw new Error('The day could not be kept')
  await change((state) => {
    if (state.inUse === null) state.inUse = mine.release
    else if (state.inUse !== mine.release) state.aside = mine.release
  })
  await worker.skipWaiting()
}

/**
 * This script's release has its place again if it lost it. A worker made
 * before the state was locked (or an engine with no locks) may have written
 * over the line that set it aside; without it `tidy` would remove a release
 * kept whole, and the device would wait for the release after it.
 */
async function standBy(): Promise<void> {
  const whole = (await (await caches.open(cacheOf(mine.release))).match(listKey)) !== undefined
  if (!whole) return
  await change((state) => {
    if (state.inUse === null) state.inUse = mine.release
    else if (state.inUse !== mine.release) state.aside = mine.release
  })
}

/** Releases that are neither in use nor set aside go. */
async function tidy(): Promise<void> {
  const state = await readState()
  const kept = new Set(
    [state.inUse, state.aside].filter((release) => release !== null).map(cacheOf),
  )
  for (const name of await caches.keys()) {
    if (name.startsWith(releasePrefix) && !kept.has(name)) await caches.delete(name)
  }
}

async function statusNow(): Promise<Status> {
  const state = await readState()
  const kept = await (await caches.open(facesCache)).keys()
  return {
    kind: 'status',
    inUse: state.inUse,
    aside: state.aside,
    dayKept: state.inUse !== null && (await dayKeptIn(state.inUse)),
    facesKept: kept.length,
    facesWanted: state.faces.length,
  }
}

async function tellAll(): Promise<void> {
  const status: FromWorker = await statusNow()
  for (const client of await worker.clients.matchAll({ type: 'window' })) {
    client.postMessage(status)
  }
}

/**
 * A face by its path. Asked with CORS and past the HTTP cache: the API may
 * answer with a redirect to the file's store, and a copy an `<img>` left in
 * the HTTP cache carries no CORS headers. Kept as a plain answer under the
 * path the app asks for.
 */
async function keepFace(cache: Cache, path: string): Promise<void> {
  const response = await fetch(path, { credentials: 'same-origin', mode: 'cors', cache: 'reload' })
  if (!response.ok) return
  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) return
  await cache.put(path, new Response(await response.blob(), { headers: { 'content-type': type } }))
}

/** Bring what is kept in line with what the page said the device holds. */
async function keepHeld(): Promise<void> {
  const state = await readState()
  if (state.day) {
    for (const release of [state.inUse, state.aside]) {
      if (release !== null) await keepDay(release)
    }
  }
  const cache = await caches.open(facesCache)
  const wanted = new Set(state.faces)
  const have = new Set<string>()
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url)
    if (wanted.has(pathname)) have.add(pathname)
    else await cache.delete(request)
  }
  const missing = state.faces.filter((path) => !have.has(path))
  async function next(): Promise<void> {
    for (let path = missing.pop(); path !== undefined; path = missing.pop()) {
      await keepFace(cache, path).catch(() => undefined)
    }
  }
  await Promise.all(Array.from({ length: atOnce }, next))
  await tellAll()
}

/* One pass at a time; a word that came meanwhile runs one more. */
let keeping: Promise<void> | undefined
let again = false

function keepHeldSoon(): Promise<void> {
  if (keeping !== undefined) {
    again = true
    return keeping
  }
  keeping = keepHeld()
    .catch(() => undefined)
    .then(() => {
      keeping = undefined
      if (!again) return undefined
      again = false
      return keepHeldSoon()
    })
  return keeping
}

/** The page that said it is loading again, and when. */
let leaving: { id: string; at: number } | undefined

/**
 * What the server says of this script. Only a plain "not found" means it
 * serves no worker any more: no answer, a slow one, a server error or a
 * redirect say nothing, and a device at the court must not lose its app to one.
 */
type Server = 'served' | 'gone' | 'unreachable'

async function probe(): Promise<Server> {
  const stop = new AbortController()
  const timer = setTimeout(() => {
    stop.abort()
  }, probeMs)
  try {
    const response = await fetch(worker.registration.active?.scriptURL ?? '/sw.js', {
      method: 'HEAD',
      cache: 'no-store',
      signal: stop.signal,
    })
    if (response.redirected) return 'unreachable'
    if (response.ok) return 'served'
    return response.status === 404 || response.status === 410 ? 'gone' : 'unreachable'
  } catch {
    return 'unreachable'
  } finally {
    clearTimeout(timer)
  }
}

/* One question at a time: an open and a page's word may ask together. */
let asking: Promise<Server> | undefined

function askServer(): Promise<Server> {
  asking ??= probe().finally(() => {
    asking = undefined
  })
  return asking
}

/** Write down what the server said, when it changes what was known. */
async function note(server: Server): Promise<State> {
  const state = await readState()
  if (server === 'unreachable' || (server === 'served') === (state.gone === null)) return state
  return change((next) => {
    if (server === 'served') next.gone = null
    else next.gone ??= Date.now()
  })
}

/** Nothing is owed, or the time to send it has passed. */
function mayLeave(state: State): boolean {
  return state.gone !== null && (!state.owed || Date.now() - state.gone >= holdMs)
}

function forgetAnswers(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, forgetMs)
    function done(): void {
      clearTimeout(timer)
      resolve()
    }
    /* While a page still has it open the request waits: the pages were sent away first. */
    const request = indexedDB.deleteDatabase(keptAnswersDatabase)
    request.onsuccess = done
    request.onerror = done
  })
}

async function forgetStore(): Promise<void> {
  try {
    const root = await worker.navigator.storage.getDirectory()
    for await (const name of root.keys()) {
      if (!storeFilePrefixes.some((start) => name.startsWith(start))) continue
      await root.removeEntry(name, { recursive: true }).catch(() => undefined)
    }
  } catch {
    /* No such storage in this browser: nothing was kept there. */
  }
}

/**
 * The server serves a build without a worker: this one ends. The pages it
 * answered load again, from the server now that this script answers nothing;
 * then everything kept for this release's pages goes (the app, the faces, the
 * kept answers, the device store), since the build now served can neither
 * show it nor remove it at a sign-out. The registration goes last: the
 * browser ends a worker with no registration and no page, and what was kept
 * would stay. The outbox stays: what a person did is theirs, and is sent when
 * a build that knows it serves again.
 */
async function leave(arriving: string | undefined): Promise<void> {
  for (const client of await worker.clients.matchAll({ type: 'window' })) {
    if (client.id !== arriving) await client.navigate(client.url).catch(() => undefined)
  }
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix)) await caches.delete(name)
  }
  await forgetAnswers()
  await forgetStore()
  await worker.registration.unregister()
}

/* Once: from then on this script answers nothing and writes nothing. */
let stepping: Promise<void> | undefined

function stepAside(arriving?: string): Promise<void> {
  stepping ??= leave(arriving)
  return stepping
}

/** Ask the server and act on its answer: a page's word that it may be time. */
async function look(): Promise<void> {
  if (mayLeave(await note(await askServer()))) await stepAside()
}

/**
 * An open on a device that already saw the server serve no worker: the
 * server's own page, when it still says so and nothing holds the device here.
 */
async function serverPage(event: FetchEvent): Promise<Response | undefined> {
  const server = await askServer()
  if (server !== 'gone' || !mayLeave(await note(server))) return undefined
  let response: Response
  try {
    response = await fetch(event.request)
  } catch {
    return undefined
  }
  event.waitUntil(stepAside(event.resultingClientId))
  return response
}

/** Whether the release set aside may answer this open (the three conditions). */
async function mayTakeOver(state: State, opening: string): Promise<boolean> {
  if (state.aside === null || state.busy) return false
  if (state.day && !(await dayKeptIn(state.aside))) return false
  const loadingAgain =
    leaving !== undefined && Date.now() - leaving.at < leavingMs ? leaving.id : undefined
  const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const others = windows.filter(
    (client) =>
      client.id !== opening && client.id !== loadingAgain && underApp(new URL(client.url).pathname),
  )
  if (others.length > 0) return false
  return (await askServer()) === 'served'
}

/** The app's one page: the release's in use, or the one set aside when it may take over. */
async function page(event: FetchEvent): Promise<Response> {
  let state = await readState()
  if (state.gone === null) {
    /*
     * Asked beside the answer, never before it: an open does not wait on the
     * network. What is learnt is acted on by a page's first word or the next
     * open, when the page that is opening now can be told to load again.
     */
    event.waitUntil(askServer().then(note))
  } else {
    const theirs = await serverPage(event)
    if (theirs !== undefined) return theirs
    state = await readState()
  }
  if (await mayTakeOver(state, event.resultingClientId)) {
    state = await change((next) => {
      if (next.aside === null) return
      next.inUse = next.aside
      next.aside = null
    })
    event.waitUntil(tidy())
  }
  const list = state.inUse === null ? undefined : await listOf(state.inUse)
  if (list !== undefined) {
    const kept = await (await caches.open(cacheOf(list.release))).match(list.page)
    if (kept !== undefined) return kept
  }
  return fetch(event.request)
}

/** A hashed file: kept ones first; one fetched is kept with the release in use. */
async function asset(event: FetchEvent): Promise<Response> {
  const kept = await caches.match(event.request.url, { ignoreVary: true })
  if (kept !== undefined) return kept
  const response = await fetch(event.request)
  if (response.ok && response.type === 'basic') {
    const copy = response.clone()
    event.waitUntil(
      readState().then(async (state) => {
        if (state.inUse === null) return
        await (await caches.open(cacheOf(state.inUse))).put(event.request.url, copy)
      }),
    )
  }
  return response
}

/** A file kept under its address in any of the caches, else the network's answer. */
async function keptOrFetched(request: Request): Promise<Response> {
  return (await caches.match(request.url, { ignoreVary: true })) ?? fetch(request)
}

/**
 * A face. One copy is kept, the whole picture, and it answers whatever width
 * is asked: offline the browser still asks for the width its `srcset` picks.
 */
async function face(request: Request, pathname: string): Promise<Response> {
  return (await (await caches.open(facesCache)).match(pathname)) ?? fetch(request)
}

/** The shell's files outside `/assets/` (icons, the manifest): the same names in every release. */
const plainFiles = new Set(mine.shell.filter((path) => !path.startsWith(assetsPrefix)))

worker.addEventListener('install', (event) => {
  event.waitUntil(install())
})

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await standBy()
      await tidy()
      await worker.clients.claim()
      await keepHeldSoon()
    })(),
  )
})

worker.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || stepping !== undefined) return
  const url = new URL(request.url)
  if (url.origin !== worker.location.origin) return
  if (request.mode === 'navigate') {
    if (underApp(url.pathname)) event.respondWith(page(event))
    return
  }
  if (url.pathname.startsWith(assetsPrefix)) {
    event.respondWith(asset(event))
    return
  }
  if (photoPath.test(url.pathname)) {
    event.respondWith(face(request, url.pathname))
    return
  }
  if (plainFiles.has(url.pathname)) event.respondWith(keptOrFetched(request))
})

function isToWorker(value: unknown): value is ToWorker {
  return typeof value === 'object' && value !== null && 'kind' in value
}

async function hear(event: ExtendableMessageEvent): Promise<void> {
  const said: unknown = event.data
  if (!isToWorker(said)) return
  switch (said.kind) {
    case 'status': {
      event.ports[0]?.postMessage(await statusNow())
      return
    }
    case 'busy': {
      const state = await change((next) => {
        next.busy = said.busy
        if (said.owed !== undefined) next.owed = said.owed
      })
      /* The last action was sent: nothing holds the device on a release its server left. */
      if (state.gone !== null) await look()
      return
    }
    case 'look': {
      await look()
      return
    }
    case 'held': {
      const before = await readState()
      /* Another account's faces are not this one's to see. */
      if (before.account !== said.account) await caches.delete(facesCache)
      await change((state) => {
        state.account = said.account
        state.day = said.day
        state.faces = said.faces.filter((path) => photoPath.test(path))
      })
      await keepHeldSoon()
      return
    }
    case 'forget': {
      await caches.delete(facesCache)
      await change((state) => {
        state.account = null
        state.day = false
        state.faces = []
        state.busy = false
      })
      await tellAll()
      return
    }
    case 'leaving': {
      if (event.source !== null && 'id' in event.source) {
        leaving = { id: event.source.id, at: Date.now() }
      }
    }
  }
}

worker.addEventListener('message', (event) => {
  if (stepping === undefined) event.waitUntil(hear(event))
})
