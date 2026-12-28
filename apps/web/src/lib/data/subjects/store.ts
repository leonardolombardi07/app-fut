import {
  SubjectKey,
  idsNamedBy,
  namedResources,
  subjectKey,
  subjectOf,
  type ResourceName,
  type SubjectAsked,
  type SubjectsAnswer,
  type SubjectsRequest,
  type Wrote,
} from '@repo/domain'
import { ApiRequestError } from '@repo/api-client'
import { reportCaught } from '@/lib/telemetry'
import { api, ensureBackend } from '../backend'
import { onHeard, type Heard } from '../live'
import { dayOn, gameOn, watchPlay } from '../pace'
import { currentPlayerId } from '../persona'
import { prototypeEnabled } from '../prototype'
import { currentClientId, signedIn } from '../real-api'
import { fakePublish } from '../fake-vendor'
import { startRealtime } from '../signals'
import {
  feedOf,
  markerHomes,
  openCollections,
  dropCollections,
  openedDevice,
  subjectCollections,
  subjectResources,
  type Marker,
  type MissingMark,
} from './collections'
import { countPrefetch, countReread, countWrote, signedOutWhy, startCounting } from './counters'
import { forgetFiles, openDevice, type Device } from './device'
import { SubjectIndex } from './held'
import { onLeading, openTabs, roleKnown, startLeading, tabGeneration, tabId } from './leader'

/*
 * The subject store (docs/design/data-loading.md sections 4 and 17, D2 piece
 * 4): it asks for the subjects screens open, writes each answer's rows into
 * the subject collections in one go, keeps its own index of what is held, and
 * lets a subject go once nothing has held it for a while. One request is in
 * flight at a time and later asks wait for the next: two answers applied out
 * of order could put an older copy of a row two subjects share over a newer
 * one. Outside React; screens read it through `ready.ts`.
 *
 * Where the device keeps the rows (piece 6), the store first reads back what
 * it kept: the subjects restored are ready before any request, and each is
 * asked "since" once, when first opened. Only the tab that leads runs it then;
 * the others read the rows it writes, forward what they open and hold, and
 * mirror its states. Where the device keeps nothing, every tab runs its own.
 */

/**
 * - `starting`: the device is opening; nothing is asked yet.
 * - `local`: rows in memory, this tab's own store.
 * - `leader`: rows on the device, this tab runs the store for all of them.
 * - `follower`: rows on the device, another tab runs it.
 */
export type StoreMode = 'starting' | 'local' | 'leader' | 'follower'

let mode: StoreMode = 'starting'

export function storeMode(): StoreMode {
  return mode
}

function running(): boolean {
  return mode === 'local' || mode === 'leader'
}

export type SubjectState =
  | { kind: 'loading' }
  | { kind: 'ready'; version: number; access: string }
  /** Not there, or not this reader's (never told apart): its rows are gone. */
  | { kind: 'missing' }
  | { kind: 'failed'; error: unknown }

const loading: SubjectState = { kind: 'loading' }

/** The wire's cap on subjects per request (`SubjectsRequest`). */
const askAtMost = 20

/** How long a subject nothing holds stays, so going back to a screen asks only "since". */
const releaseAfterMs = 30_000

const index = new SubjectIndex()
const states = new Map<SubjectKey, SubjectState>()
/** This tab's own holds. */
const holds = new Map<SubjectKey, number>()
/** What the other tabs hold, by tab: counted by the leader only. */
const tabHolds = new Map<string, Map<SubjectKey, number>>()
/** Restored from the device and not yet asked this load: asked "since" when first opened. */
const unconfirmed = new Set<SubjectKey>()
const releaseTimers = new Map<SubjectKey, ReturnType<typeof setTimeout>>()
/** The highest version heard of each subject, to ask again for one heard while its answer was on the way. */
const heardVersions = new Map<SubjectKey, number>()
/** The heard version a subject was asked again for once already (`apply`). */
const askedAgainFor = new Map<SubjectKey, number>()

const wanted = new Set<SubjectKey>()
/** In the request now in flight. */
const onTheWay = new Set<SubjectKey>()
/**
 * Answered for the first time, its rows not yet visible on the device: not
 * ready, and not to be asked again. Opening one would otherwise ask it once
 * more, "since" what just came (each caixa day was read twice).
 */
const landing = new Set<SubjectKey>()

/** Asked, answered or on its way: opening it asks nothing. */
function known(key: SubjectKey): boolean {
  return states.has(key) || wanted.has(key) || onTheWay.has(key) || landing.has(key)
}
/** Asked next without "since": the prototype's mock cannot say what another tab wrote. */
const askWhole = new Set<SubjectKey>()
/* The version held when each subject on its way was asked: tells a race from a store that is behind. */
const askedFrom = new Map<SubjectKey, number | undefined>()
let asking = false
/* Set while subjects are read whole after another epoch: the outbox waits for it. */
let rereading = false

/* ------------------------------ Who listens ------------------------------- */

const listeners = new Set<() => void>()

/** Why a subject's rows no longer stand for this reader: gone (a lost membership) or read under another access. */
export type SubjectLoss = 'missing' | 'access'

const lossListeners = new Set<(key: SubjectKey, why: SubjectLoss) => void>()

/**
 * Told when a subject is lost to this reader, never on a plain release: what
 * keeps a copy of answers read from it (C22.7, offline) drops that copy. Told
 * in the tab that leads, which is the one that reads the server.
 */
export function onSubjectLost(listener: (key: SubjectKey, why: SubjectLoss) => void): () => void {
  lossListeners.add(listener)
  return function stop() {
    lossListeners.delete(listener)
  }
}

function lost(key: SubjectKey, why: SubjectLoss): void {
  for (const listener of lossListeners) {
    /* One listener failing must not keep the others from hearing. */
    try {
      listener(key, why)
    } catch (error) {
      reportCaught(error)
    }
  }
}

export function onStore(listener: () => void): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

/** Bumped on every change, so a snapshot can be rebuilt only when needed. */
let revision = 0

function changed(): void {
  revision += 1
  for (const listener of listeners) listener()
  if (mode === 'leader') tellStatesSoon()
}

export function storeRevision(): number {
  return revision
}

export function stateOf(key: SubjectKey): SubjectState {
  return states.get(key) ?? loading
}

/* ----------------------------- The proof's log ---------------------------- */

/** One request and what came of it, for `/dev/subjects`. */
export type Asked = {
  at: number
  asked: SubjectAsked[]
  answered: string[]
  rows: number
  dropped: number
  ms: number
  failed?: string
}

let asks: readonly Asked[] = []

export function recentAsks(): readonly Asked[] {
  return asks
}

function logAsk(entry: Asked): void {
  asks = [entry, ...asks].slice(0, 30)
}

/* ------------------------------- Starting --------------------------------- */

let started = false
let opened: Promise<void> | undefined

function start(): void {
  if (started) return
  started = true
  startLeading(currentPlayerId())
  /* What tells `live.ts` that a subject moved: the poll, or another tab's mock. */
  startRealtime()
  watchPlay(playOnHere)
  opened = openStore()
  onHeard((heard) => {
    /*
     * Every tab polls while on screen, but only the leader asks the server:
     * what a follower hears goes to the leader, which may be hidden and not
     * polling (a message wakes a hidden tab at once, unlike its timers).
     */
    if (mode === 'follower') {
      tell({ kind: 'heard', heard })
      return
    }
    heardMoves(heard)
  })
}

/** The leader asks again for what moved past the version it holds. */
function heardMoves(heard: Heard): void {
  if (!running()) return
  if (heard.kind === 'everything') {
    for (const key of index.subjects()) {
      if (prototypeEnabled) askWhole.add(key)
      wanted.add(key)
    }
  } else {
    for (const moved of heard.moved) {
      const key = SubjectKey.safeParse(moved.subject)
      if (!key.success) continue
      heardVersions.set(key.data, Math.max(heardVersions.get(key.data) ?? 0, moved.version))
      const held = index.subject(key.data)
      if (held !== undefined && moved.version > held.version) wanted.add(key.data)
    }
  }
  void pump()
}

/* ------------------------------ The device -------------------------------- */

/** How long opening the device and reading back what it kept took, for the proof. */
let restoreMs: number | undefined

export function restoreTook(): number | undefined {
  return restoreMs
}

/** Resolves once the collections are open and what the device kept is read back. */
export function whenStoreOpen(): Promise<void> {
  start()
  return opened ?? Promise.resolve()
}

/** The account whose rows this device may keep: none while nobody is signed in. */
function keptAccount(): string | undefined {
  return prototypeEnabled || signedIn() ? currentPlayerId() : undefined
}

/*
 * The device's file is one account's: when another signs in (in another
 * tab, or the prototype's switcher), this page starts again under it.
 */
function sameAccount(): void {
  const opened = openedDevice()?.device
  if (opened?.kind === 'kept' && keptAccount() !== opened.account && !forgotten) {
    window.location.reload()
  }
}

/** Set once this tab's account signed out: the store writes nothing more. */
let forgotten = false

async function openStore(): Promise<void> {
  const began = performance.now()
  const account = keptAccount()
  /* Another account's rows: signed out elsewhere, or another person on this browser. */
  await forgetFiles(account)
  let device: Device =
    account === undefined
      ? { kind: 'memory', account: currentPlayerId(), why: signedOutWhy }
      : await openDevice(account)
  try {
    await openCollections(device)
    /*
     * A new file commits here, before anything is read into it: a commit that
     * fails leaves it empty, and this page reads from memory rather than
     * writing, one write after another, into a file with no tables.
     */
    if (device.kind === 'kept') await device.settle()
  } catch (error) {
    if (device.kind === 'memory') throw error
    /* A new file that could not be made stays empty, made again next time; this page reads from memory. */
    reportCaught(error)
    await device.abandon().catch(reportCaught)
    await dropCollections().catch(reportCaught)
    await device.close().catch(reportCaught)
    device = { kind: 'memory', account: device.account, why: String(error) }
    await openCollections(device)
  }
  startCounting(
    () => device,
    () => mode,
  )
  if (device.kind === 'memory') mode = 'local'
  else if ((await roleKnown(device.account)) === 'leader') becomeLeader()
  else becomeFollower()
  onLeading(() => {
    if (mode === 'follower') becomeLeader()
  })
  watchPage()
  /*
   * Every tab with the store runs the outbox, not only one that queued a
   * command: the leader sends what any tab queued, so a leader on a page that
   * never writes must still send. Dynamic: the outbox imports this module.
   */
  void import('./outbox').then(({ startOutbox }) => {
    startOutbox()
  }, reportCaught)
  /* Changed while the device was opening. */
  sameAccount()
  restoreMs = Math.round(performance.now() - began)
  changed()
  void pump()
}

/*
 * The library's worker ends when the page is hidden for good; a page the
 * browser brings back from its cache has no worker, so it loads again.
 */
function watchPage(): void {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload()
  })
  window.addEventListener('pagehide', () => {
    if (mode === 'follower') tell({ kind: 'bye', tab: tabId })
  })
  window.addEventListener('focus', sameAccount)
  window.addEventListener('storage', sameAccount)
  window.addEventListener('mock:persona-change', sameAccount)
  document.addEventListener('visibilitychange', sameAccount)
  /*
   * Signing out is a link to `/sair`, in more than one screen: whichever it
   * is, what this device keeps for the account goes first (its rows, its
   * waiting commands), then the page leaves. Only a page that opened the
   * store has anything here to remove; a start with nobody signed in removes
   * the rest.
   */
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement)) return
      const href = link.href
      if (new URL(href).pathname !== signOutPath) return
      event.preventDefault()
      function leave(): void {
        window.location.assign(href)
      }
      /* Never kept from leaving: what is not removed now goes at the next start. */
      const timer = setTimeout(leave, signOutWaitMs)
      void forgetSignedOut().finally(() => {
        clearTimeout(timer)
        leave()
      })
    },
    { capture: true },
  )
}

const signOutPath = '/sair'
const signOutWaitMs = 3000

async function forgetSignedOut(): Promise<void> {
  const account = currentPlayerId()
  /* Every tab of the account closes its handle on the file, so it can go. */
  tell({ kind: 'forget' })
  /* Dynamic: the outbox imports this module. */
  const { forgetAccount } = await import('./outbox')
  await Promise.all([forgetDevice(), forgetAccount(account)]).catch(reportCaught)
}

/**
 * Everything the subject layer keeps on this device, for every account: the
 * files of rows (every tab first closes its handle on them) and every waiting
 * command. For the prototype's "Zerar dados", which starts the mock data over:
 * kept subjects of the old data must not survive it.
 */
export async function forgetEverything(): Promise<void> {
  tell({ kind: 'forget' })
  const { forgetAllWaiting } = await import('./outbox-storage')
  await Promise.all([forgetDevice(), forgetAllWaiting()]).catch(reportCaught)
}

/**
 * Remove what the device keeps for the signed-in account: the file of rows.
 * For sign-out and a session the server no longer knows; what stays in
 * memory goes with the page.
 */
export async function forgetDevice(): Promise<void> {
  forgotten = true
  const device = openedDevice()?.device
  if (device?.kind === 'kept') await device.close()
  await forgetFiles()
}

/**
 * Rebuild the index from what the device kept (rows tell their subjects,
 * each subject's marker its version) and restore the subjects whose markers
 * agree in every collection they may be in. A subject with rows and no such
 * marker lets them go: they are read again when it opens.
 */
function hydrate(): void {
  const found = new Map<SubjectKey, Map<string, Marker>>()
  const foundMissing = new Map<SubjectKey, Map<string, MissingMark>>()
  for (const resource of subjectResources) {
    const kept = feedOf(resource)?.kept()
    if (kept === undefined) continue
    for (const row of kept.rows) {
      for (const subject of row.subjects) {
        const key = SubjectKey.safeParse(subject)
        if (key.success) index.hold(resource, row.key, key.data)
      }
    }
    for (const { subject, marker } of kept.markers) {
      const key = SubjectKey.safeParse(subject)
      if (!key.success) continue
      let byHome = found.get(key.data)
      if (byHome === undefined) {
        byHome = new Map()
        found.set(key.data, byHome)
      }
      byHome.set(resource, marker)
    }
    for (const { subject, mark } of kept.missing) {
      const key = SubjectKey.safeParse(subject)
      if (!key.success) continue
      let byHome = foundMissing.get(key.data)
      if (byHome === undefined) {
        byHome = new Map()
        foundMissing.set(key.data, byHome)
      }
      byHome.set(resource, mark)
    }
  }
  /* The timeline most markers belong to; a subject read on another is read again. */
  const epochs = new Map<string, number>()
  for (const byHome of found.values()) {
    for (const marker of byHome.values())
      epochs.set(marker.epoch, (epochs.get(marker.epoch) ?? 0) + 1)
  }
  for (const byHome of foundMissing.values()) {
    for (const mark of byHome.values()) epochs.set(mark.epoch, (epochs.get(mark.epoch) ?? 0) + 1)
  }
  const epoch = [...epochs].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (epoch !== undefined) index.epoch = epoch
  const restored = new Set<SubjectKey>()
  for (const [key, byHome] of found) {
    const kind = subjectOf(key)?.kind
    if (kind === undefined) continue
    const markers = markerHomes(kind).map((home) => byHome.get(home))
    const first = markers[0]
    if (first === undefined) continue
    const agree = markers.every(
      (marker) => marker?.access === first.access && marker.epoch === epoch,
    )
    if (!agree) continue
    const version = Math.min(...markers.map((marker) => marker?.version ?? 0))
    index.setSubject(key, { version, access: first.access })
    states.set(key, { kind: 'ready', version, access: first.access })
    unconfirmed.add(key)
    restored.add(key)
  }
  /*
   * Answered missing on this timeline, in every collection it may be in: it
   * settles as missing, as it did online, and is asked again when opened.
   */
  const restoredMissing = new Set<SubjectKey>()
  for (const [key, byHome] of foundMissing) {
    if (restored.has(key)) continue
    const kind = subjectOf(key)?.kind
    if (kind === undefined) continue
    const agree = markerHomes(kind).every((home) => byHome.get(home)?.epoch === epoch)
    if (!agree) continue
    states.set(key, { kind: 'missing' })
    unconfirmed.add(key)
    restoredMissing.add(key)
  }
  const writes = new Writes()
  for (const key of new Set([...index.holders(), ...found.keys(), ...foundMissing.keys()])) {
    if (restored.has(key)) continue
    writes.letGoAll(key)
    index.forgetSubject(key)
    if (!restoredMissing.has(key)) writes.mark(key, undefined)
  }
  void writes.flush()
  for (const key of [...restored, ...restoredMissing]) if (holdsOf(key) === 0) releaseLater(key)
}

/* ----------------------------- Between tabs ------------------------------- */

type WireState =
  | { kind: 'loading' }
  | { kind: 'ready'; version: number; access: string }
  | { kind: 'missing' }
  | { kind: 'failed'; message: string }

type Told =
  /** A new leader asks every tab for what it holds. */
  | { kind: 'hello' }
  | { kind: 'states'; states: [SubjectKey, WireState][] }
  | { kind: 'open'; keys: SubjectKey[] }
  | { kind: 'holds'; tab: string; holds: [SubjectKey, number][] }
  | { kind: 'askAgain'; key: SubjectKey; whole: boolean }
  /** A follower's write landed: the leader asks what it holds again. */
  | { kind: 'askHeld' }
  /** A follower's write landed with what it wrote: the leader applies it as its own. */
  | { kind: 'wrote'; wrote: Wrote[] }
  /** What a follower's poll or socket heard: the leader, perhaps hidden, asks for it. */
  | { kind: 'heard'; heard: Heard }
  | { kind: 'bye'; tab: string }
  /** The account signs out: close the file and remove it. */
  | { kind: 'forget' }

let channel: BroadcastChannel | undefined

function tell(told: Told): void {
  channel?.postMessage(told)
}

function listen(): void {
  if (channel !== undefined || typeof BroadcastChannel === 'undefined') return
  channel = new BroadcastChannel(`subjects:${tabGeneration}:${currentPlayerId()}`)
  channel.addEventListener('message', (event: MessageEvent<Told>) => {
    heard(event.data)
  })
}

function heard(told: Told): void {
  if (told.kind === 'forget') {
    void forgetDevice()
    return
  }
  if (mode === 'follower') {
    if (told.kind === 'hello') tellHolds()
    else if (told.kind === 'states') mirror(told.states)
    return
  }
  if (mode !== 'leader') return
  if (told.kind === 'open') for (const key of told.keys) open(key)
  else if (told.kind === 'holds') {
    const before = tabHolds.get(told.tab)
    tabHolds.set(told.tab, new Map(told.holds))
    for (const [key] of told.holds) {
      open(key)
      const timer = releaseTimers.get(key)
      if (timer !== undefined) clearTimeout(timer)
      releaseTimers.delete(key)
    }
    for (const key of before?.keys() ?? []) if (holdsOf(key) === 0) releaseLater(key)
    tellStatesSoon()
  } else if (told.kind === 'askAgain') askAgain(told.key, told.whole)
  else if (told.kind === 'askHeld') askHeldAgain()
  else if (told.kind === 'wrote') applyWrote(told.wrote)
  else if (told.kind === 'heard') heardMoves(told.heard)
  else if (told.kind === 'bye') dropTab(told.tab)
}

function dropTab(tab: string): void {
  const held = tabHolds.get(tab)
  tabHolds.delete(tab)
  for (const key of held?.keys() ?? []) if (holdsOf(key) === 0) releaseLater(key)
}

let statesTold = false

function tellStatesSoon(): void {
  if (statesTold) return
  statesTold = true
  queueMicrotask(() => {
    statesTold = false
    tell({
      kind: 'states',
      states: [...states].map(([key, state]) => [
        key,
        state.kind === 'failed'
          ? {
              kind: 'failed',
              message: state.error instanceof Error ? state.error.message : String(state.error),
            }
          : state,
      ]),
    })
  })
}

function mirror(told: [SubjectKey, WireState][]): void {
  states.clear()
  for (const [key, state] of told) {
    states.set(
      key,
      state.kind === 'failed' ? { kind: 'failed', error: new Error(state.message) } : state,
    )
  }
  changed()
}

function tellHolds(): void {
  tell({ kind: 'holds', tab: tabId, holds: [...holds] })
}

let opensTold = new Set<SubjectKey>()

function tellOpenSoon(key: SubjectKey): void {
  if (opensTold.has(key)) return
  const first = opensTold.size === 0
  opensTold.add(key)
  if (!first) return
  queueMicrotask(() => {
    const keys = [...opensTold]
    opensTold = new Set()
    tell({ kind: 'open', keys })
  })
}

function becomeFollower(): void {
  mode = 'follower'
  listen()
  /* Ask the leader for its states, and tell it what this tab holds. */
  tellHolds()
  for (const key of holds.keys()) tellOpenSoon(key)
}

function becomeLeader(): void {
  const wasFollowing = mode === 'follower'
  mode = 'leader'
  listen()
  states.clear()
  hydrate()
  if (wasFollowing) {
    /* What this tab opened while following is asked by it now. */
    for (const key of holds.keys()) open(key)
  }
  tell({ kind: 'hello' })
  setInterval(() => void pruneTabs(), releaseAfterMs)
  changed()
  void pump()
}

/** Let go what tabs that closed without a word still held. */
async function pruneTabs(): Promise<void> {
  const open = await openTabs()
  if (open === undefined) return
  for (const tab of [...tabHolds.keys()]) if (!open.has(tab)) dropTab(tab)
}

/* -------------------------------- Holding --------------------------------- */

/**
 * A screen opens a subject: asked unless held or on its way. Safe to call
 * while rendering: it tells no listener at once. A failed one is asked again
 * only by `askAgain` (the page's way to try again), never by rendering it.
 */
export function open(key: SubjectKey): void {
  start()
  if (mode === 'follower') {
    tellOpenSoon(key)
    return
  }
  if (unconfirmed.delete(key)) want(key)
  else if (!known(key)) want(key)
  if (holdsOf(key) === 0) releaseLater(key)
}

/** A mounted screen holds a subject; the returned function lets it go. */
export function hold(key: SubjectKey): () => void {
  open(key)
  if (prefetched.delete(key)) countPrefetch('used')
  holds.set(key, (holds.get(key) ?? 0) + 1)
  const timer = releaseTimers.get(key)
  if (timer !== undefined) clearTimeout(timer)
  releaseTimers.delete(key)
  if (mode === 'follower') tellHolds()
  changed()
  return function letGo() {
    const count = (holds.get(key) ?? 1) - 1
    if (count > 0) holds.set(key, count)
    else {
      holds.delete(key)
      if (running()) releaseLater(key)
    }
    if (mode === 'follower') tellHolds()
    changed()
  }
}

/** Every hold on a subject: this tab's, and the leader's count of the other tabs'. */
export function holdsOf(key: SubjectKey): number {
  let count = holds.get(key) ?? 0
  for (const held of tabHolds.values()) count += held.get(key) ?? 0
  return count
}

/** Whether a day or a championship this tab holds is being played (`pace.ts`). */
function playOnHere(): boolean {
  const now = Date.now()
  const { sessions, matches } = subjectCollections()
  return (
    sessions?.toArray.some((day) => holds.has(subjectKey('day', day.id)) && dayOn(day, now)) ===
      true ||
    matches?.toArray.some(({ context, ...game }) => {
      const key =
        context.kind === 'session'
          ? subjectKey('day', context.sessionId)
          : subjectKey('cup', context.competitionId)
      return holds.has(key) && gameOn(game, now)
    }) === true
  )
}

function releaseLater(key: SubjectKey, after = releaseAfterMs): void {
  const prior = releaseTimers.get(key)
  if (prior !== undefined) clearTimeout(prior)
  releaseTimers.set(
    key,
    setTimeout(() => {
      releaseTimers.delete(key)
      prefetched.delete(key)
      if (running() && holdsOf(key) === 0) release(key)
    }, after),
  )
}

/** How long a subject read ahead stays with nothing holding it: a screen opened within it shows at once. */
const prefetchKeepMs = 5 * 60_000

/** At most this many subjects read ahead and held by nothing: the oldest goes first. */
const prefetchCap = 8

/** Subjects read ahead and not held, oldest first (a `Set` keeps insertion order). */
const prefetched = new Set<SubjectKey>()

/** What `prefetch` did, for the proof screen and the counters. */
export type Prefetched = 'asked' | 'kept' | 'skipped'

/**
 * Read a subject ahead of the screen that will hold it: on intent (a hover,
 * a touch, a focus) or when the page is idle. Asked once; kept a few minutes
 * though nothing holds it, so the screen opened within them shows at once;
 * at most `prefetchCap` such subjects, the oldest let go first. Nothing while
 * the page is hidden or offline: a prefetch is a guess, never worth a retry.
 */
export function prefetch(key: SubjectKey): Prefetched {
  const did = readAhead(key)
  countPrefetch(did)
  return did
}

function readAhead(key: SubjectKey): Prefetched {
  if (document.hidden || !navigator.onLine) return 'skipped'
  const already = known(key)
  open(key)
  if (holdsOf(key) > 0) return 'kept'
  prefetched.delete(key)
  prefetched.add(key)
  releaseLater(key, prefetchKeepMs)
  for (const oldest of prefetched) {
    if (prefetched.size <= prefetchCap) break
    prefetched.delete(oldest)
    if (holdsOf(oldest) === 0) releaseLater(oldest, 0)
  }
  return already ? 'kept' : 'asked'
}

/** The subjects read ahead and held by nothing yet, oldest first. */
export function prefetchedSubjects(): SubjectKey[] {
  return [...prefetched]
}

/** Let a subject go now: its version, and every row no other subject holds. */
export function release(key: SubjectKey): void {
  if (!running()) return
  const writes = new Writes()
  writes.letGoAll(key)
  index.forgetSubject(key)
  writes.mark(key, undefined)
  void writes.flush()
  states.delete(key)
  wanted.delete(key)
  landing.delete(key)
  unconfirmed.delete(key)
  changed()
}

/** Ask a subject again: "since" what is held, or whole with `whole`. */
export function askAgain(key: SubjectKey, whole = false): void {
  if (mode === 'follower') {
    tell({ kind: 'askAgain', key, whole })
    return
  }
  if (whole) askWhole.add(key)
  want(key)
}

/** For the proof: pretend the device read a subject under another `access` or epoch. */
export function pretend(change: {
  access?: { key: SubjectKey; access: string }
  epoch?: string
}): void {
  if (change.access !== undefined) {
    const held = index.subject(change.access.key)
    if (held !== undefined)
      index.setSubject(change.access.key, { ...held, access: change.access.access })
  }
  if (change.epoch !== undefined) index.epoch = change.epoch
  changed()
}

export function heldSubjects(): SubjectKey[] {
  const held = [...holds.keys(), ...[...tabHolds.values()].flatMap((byTab) => [...byTab.keys()])]
  return [...new Set([...index.subjects(), ...states.keys(), ...held])]
}

export function rowsHeldBy(key: SubjectKey): number {
  return index.countOf(key)
}

export function heldEpoch(): string | undefined {
  return index.epoch
}

/* -------------------------------- Asking ---------------------------------- */

function want(key: SubjectKey): void {
  wanted.add(key)
  void pump()
}

async function pump(): Promise<void> {
  if (asking) return
  asking = true
  try {
    /* Nothing is asked before what the device kept is read back. */
    await opened
    if (!running() || forgotten) return
    /* Subjects opened in the same task (a screen and its parts) go in one request. */
    await new Promise((resolve) => setTimeout(resolve, 0))
    while (wanted.size > 0) {
      const keys = [...wanted].slice(0, askAtMost)
      for (const key of keys) {
        wanted.delete(key)
        onTheWay.add(key)
      }
      try {
        await ask(keys)
      } finally {
        onTheWay.clear()
      }
    }
  } finally {
    asking = false
    if (rereading && wanted.size === 0) {
      rereading = false
      changed()
    }
  }
}

function asked(key: SubjectKey): SubjectAsked {
  const held = index.subject(key)
  const whole = askWhole.delete(key)
  askedFrom.set(key, held?.version)
  if (held === undefined || whole) return { key }
  return { key, since: held.version, access: held.access }
}

async function ask(keys: SubjectKey[]): Promise<void> {
  const subjects = keys.map(asked)
  const request: SubjectsRequest =
    index.epoch === undefined ? { subjects } : { epoch: index.epoch, subjects }
  const began = performance.now()
  try {
    await ensureBackend()
    const answer = await api.subjects(request)
    /* Signed out while it was on its way: the file is closed, nothing is written. */
    if (forgotten) return
    const { rows, dropped } = apply(answer)
    logAsk({
      at: Date.now(),
      asked: subjects,
      answered: answer.subjects.map((subject) => `${subject.key} ${subject.kind}`),
      rows,
      dropped,
      ms: Math.round(performance.now() - began),
    })
  } catch (error) {
    for (const key of keys) {
      /*
       * A subject already settled stays as it was, shown or known missing (with
       * no connection, a mark the device kept); the next signal asks again.
       */
      const kind = states.get(key)?.kind
      if (kind !== 'ready' && kind !== 'missing') states.set(key, { kind: 'failed', error })
    }
    /* The session is over: nothing it read stays on the device. */
    if (error instanceof ApiRequestError && error.code === 'unauthenticated') void forgetDevice()
    logAsk({
      at: Date.now(),
      asked: subjects,
      answered: [],
      rows: 0,
      dropped: 0,
      ms: Math.round(performance.now() - began),
      failed: error instanceof Error ? error.message : String(error),
    })
  }
  changed()
}

/* -------------------------------- Applying -------------------------------- */

const nameable = new Set<ResourceName>(namedResources)

function resourceNamed(name: string): ResourceName | undefined {
  return subjectResources.find((resource) => resource === name)
}

/**
 * The writes of one answer, gathered by key and written at the end, each
 * collection in one sync transaction and all of them in the same task: a row
 * two subjects of one answer carry is written once, and a screen never sees
 * one collection ahead of another. Each row carries the subjects holding it,
 * and every collection a subject may be in carries its marker, in the same
 * commit as its rows: a commit that waits keeps the older marker there, so
 * the lowest marker of a subject is never ahead of the rows the device kept.
 */
class Writes {
  /* Subjects whose marker changes: the new one, or `undefined` to clear it. */
  readonly #marks = new Map<SubjectKey, Marker | MissingMark | undefined>()
  /* Whether the collection had the key before this answer. */
  readonly #had = new Map<ResourceName, Map<string, boolean>>()
  /* Keys with a new row from this answer. */
  readonly #fresh = new Map<ResourceName, Set<string>>()
  rows = 0
  dropped = 0
  /** Rows of the resources a subject may only name, whichever part of the answer carried them. */
  readonly nameable: { resource: ResourceName; key: string; raw: unknown }[] = []

  #touch(resource: ResourceName, key: string): void {
    let had = this.#had.get(resource)
    if (had === undefined) {
      had = new Map()
      this.#had.set(resource, had)
    }
    if (!had.has(key)) had.set(key, index.isHeld(resource, key))
  }

  /** Check a row from the wire and keep it; a row that fails is dropped, its subject still loads. */
  take(name: string, raw: unknown): { resource: ResourceName; key: string } | undefined {
    const resource = resourceNamed(name)
    const key = resource === undefined ? undefined : feedOf(resource)?.parse(raw)
    if (resource === undefined || key === undefined) {
      this.dropped += 1
      return undefined
    }
    this.#touch(resource, key)
    let fresh = this.#fresh.get(resource)
    if (fresh === undefined) {
      fresh = new Set()
      this.#fresh.set(resource, fresh)
    }
    fresh.add(key)
    this.rows += 1
    if (nameable.has(resource)) this.nameable.push({ resource, key, raw })
    return { resource, key }
  }

  holdBy(subject: SubjectKey, resource: ResourceName, key: string): void {
    index.hold(resource, key, subject)
  }

  letGo(subject: SubjectKey, resource: ResourceName, key: string): void {
    this.#touch(resource, key)
    index.unhold(resource, key, subject)
  }

  letGoAll(subject: SubjectKey): void {
    for (const [resource, keys] of index.rowsOf(subject)) {
      for (const key of keys) this.letGo(subject, resource, key)
    }
  }

  mark(subject: SubjectKey, marker: Marker | MissingMark | undefined): void {
    this.#marks.set(subject, marker)
  }

  /** Writes everything; resolves once it is visible, or `undefined` when it already is. */
  flush(): Promise<void> | undefined {
    const pending: Promise<void>[] = []
    const marksIn = new Map<ResourceName, [SubjectKey, Marker | MissingMark | undefined][]>()
    for (const [subject, marker] of this.#marks) {
      const kind = subjectOf(subject)?.kind
      if (kind === undefined) continue
      for (const home of markerHomes(kind)) {
        let marks = marksIn.get(home)
        if (marks === undefined) {
          marks = []
          marksIn.set(home, marks)
        }
        marks.push([subject, marker])
      }
    }
    for (const resource of new Set([...this.#had.keys(), ...marksIn.keys()])) {
      const feed = feedOf(resource)
      if (feed === undefined) continue
      const fresh = this.#fresh.get(resource)
      feed.begin()
      for (const [key, present] of this.#had.get(resource) ?? []) {
        const held = index.isHeld(resource, key)
        if (held && fresh?.has(key) === true) feed.put(key, present, index.holdersOf(resource, key))
        else if (held && present) feed.relabel(key, index.holdersOf(resource, key))
        else if (!held && present) feed.remove(key)
      }
      for (const [subject, marker] of marksIn.get(resource) ?? []) feed.mark(subject, marker)
      const visible = feed.commit()
      if (visible !== true) pending.push(visible)
    }
    if (this.dropped > 0) {
      reportCaught(new Error(`${String(this.dropped)} subject rows did not match the contract`))
    }
    return pending.length === 0 ? undefined : Promise.all(pending).then(() => undefined)
  }
}

function apply(answer: SubjectsAnswer): { rows: number; dropped: number } {
  const answered = new Set(answer.subjects.map((subject) => subject.key))
  const sameEpoch = index.epoch === undefined || answer.epoch === index.epoch
  const writes = new Writes()
  /* Another timeline: every version held is from the old one, so read those subjects whole. */
  if (!sameEpoch) {
    for (const key of index.subjects()) {
      if (answered.has(key)) continue
      index.forgetVersion(key)
      writes.mark(key, undefined)
      wanted.add(key)
      rereading = true
      countReread('epoch')
    }
  }
  index.epoch = answer.epoch

  /* What each subject's rows in this answer name, to tell who holds a named row. */
  const namers = new Map<SubjectKey, Set<string>>()
  /* Subjects this answer makes ready, set once their rows are visible. */
  const readied: [SubjectKey, SubjectState & { kind: 'ready' }][] = []
  const sinceSubjects: SubjectKey[] = []

  for (const subject of answer.subjects) {
    unconfirmed.delete(subject.key)
    if (subject.kind === 'missing') {
      /* Not there or not this reader's any more (a lost membership): its rows leave the device. */
      const already = states.get(subject.key)?.kind === 'missing'
      writes.letGoAll(subject.key)
      index.forgetSubject(subject.key)
      writes.mark(subject.key, { missing: true, epoch: answer.epoch })
      states.set(subject.key, { kind: 'missing' })
      /*
       * Told once, when it becomes missing: asked again and still missing, the
       * answers read from it were dropped then. A subject let go and then
       * lost (its state forgotten) is told again, so nothing read under a
       * membership outlives it.
       */
      if (!already) lost(subject.key, 'missing')
      continue
    }
    const held = index.subject(subject.key)
    if (held !== undefined && held.access !== subject.access) lost(subject.key, 'access')
    const from = askedFrom.get(subject.key)
    askedFrom.delete(subject.key)
    if (sameEpoch && held !== undefined && held.version > subject.version) {
      /*
       * Read before a write this device applied from its `wrote` while the
       * answer was on its way: it would put old rows back. Asked again.
       */
      if (from !== undefined && subject.version >= from) {
        answered.delete(subject.key)
        wanted.add(subject.key)
        continue
      }
      /*
       * Below what was held when asked: the store is behind this device (a
       * store restored to an earlier point keeps its epoch). A whole answer
       * is the truth and replaces what is held; a "since" one cannot be
       * applied over newer rows, so the subject is read whole, once.
       */
      if (subject.kind === 'since') {
        countReread('behind')
        askWhole.add(subject.key)
        answered.delete(subject.key)
        wanted.add(subject.key)
        continue
      }
    }
    const named = new Set<string>()
    if (subject.kind === 'whole') {
      /* A whole answer replaces what was held: let it all go, then hold what came. */
      writes.letGoAll(subject.key)
      for (const [name, rows] of Object.entries(subject.rows)) {
        for (const raw of rows) {
          idsNamedBy(raw, named)
          const taken = writes.take(name, raw)
          if (taken !== undefined) writes.holdBy(subject.key, taken.resource, taken.key)
        }
      }
    } else {
      sinceSubjects.push(subject.key)
      for (const [name, rows] of Object.entries(subject.changed)) {
        for (const raw of rows) {
          idsNamedBy(raw, named)
          const taken = writes.take(name, raw)
          if (taken !== undefined) writes.holdBy(subject.key, taken.resource, taken.key)
        }
      }
      for (const [name, keys] of Object.entries(subject.gone)) {
        const resource = resourceNamed(name)
        if (resource === undefined) continue
        for (const key of keys) writes.letGo(subject.key, resource, key)
      }
    }
    namers.set(subject.key, named)
    index.setSubject(subject.key, { version: subject.version, access: subject.access })
    writes.mark(subject.key, {
      version: subject.version,
      access: subject.access,
      epoch: answer.epoch,
    })
    readied.push([subject.key, { kind: 'ready', version: subject.version, access: subject.access }])
  }

  /* The rows the answer names, taken first: who holds them is settled below. */
  const namedRows: { resource: ResourceName; key: string }[] = []
  for (const [name, rows] of Object.entries(answer.named)) {
    for (const raw of rows) {
      const taken = writes.take(name, raw)
      if (taken !== undefined) namedRows.push(taken)
    }
  }

  /*
   * A row a subject names is held by it, whichever part of the answer carried
   * it: the answer carries a row once, so a player the core holds as its own
   * and the day only names comes in the core's rows, not in `named`, and the
   * day must keep it when the core goes. What that row names in turn (a
   * player's person, a person's photo) is held too, until nothing new is named.
   */
  const holdersAtAll = [...namers.keys()]
  for (const holder of holdersAtAll) {
    const named = namers.get(holder)
    if (named === undefined) continue
    const held = new Set<string>()
    let grew = true
    while (grew) {
      grew = false
      for (const { resource, key, raw } of writes.nameable) {
        const id = `${resource}:${key}`
        if (held.has(id) || !named.has(key)) continue
        held.add(id)
        writes.holdBy(holder, resource, key)
        const before = named.size
        idsNamedBy(raw, named)
        if (named.size > before) grew = true
      }
    }
  }

  /*
   * A "since" answer also sends a named row that changed, which only an older
   * row names: it keeps the holders it has or, when no subject holds it, is
   * held by the answer's "since" subjects (else all of them). A named row a
   * subject stops naming stays until the subject is read whole or let go.
   */
  for (const { resource, key } of namedRows) {
    if (index.isHeld(resource, key)) continue
    for (const holder of sinceSubjects.length > 0 ? sinceSubjects : holdersAtAll) {
      writes.holdBy(holder, resource, key)
    }
  }

  const visible = writes.flush()
  if (visible !== undefined) {
    notVisibleYet.add(visible)
    void visible.finally(() => notVisibleYet.delete(visible))
  }
  /*
   * A subject read for the first time turns ready only once its rows are
   * visible: the device's file commits after a turn, and a screen that waits
   * for the subject would otherwise find nothing (a deep link's "not found").
   * One already shown keeps showing what it has meanwhile.
   */
  if (visible === undefined) for (const [key, state] of readied) states.set(key, state)
  else {
    for (const [key, state] of readied)
      if (states.get(key)?.kind === 'ready') states.set(key, state)
      else landing.add(key)
    void visible.then(
      () => {
        let any = false
        for (const [key, state] of readied) {
          landing.delete(key)
          if (index.subject(key)?.version !== state.version) continue
          states.set(key, state)
          any = true
        }
        if (any) changed()
      },
      (error: unknown) => {
        /* Not committed: the next screen to open it asks again. */
        for (const [key] of readied) landing.delete(key)
        changed()
        reportCaught(error)
      },
    )
  }

  /*
   * A move heard while this answer was on its way: ask again for it, once.
   * A version that is still not there after that is not coming (another
   * tab's mock numbers its own, a version from before a restore): asking
   * again on every answer would never stop.
   */
  for (const key of answered) {
    const held = index.subject(key)
    const heard = heardVersions.get(key) ?? 0
    if (held === undefined || heard <= held.version) continue
    if (askedAgainFor.get(key) === heard) {
      heardVersions.delete(key)
      askedAgainFor.delete(key)
      continue
    }
    askedAgainFor.set(key, heard)
    wanted.add(key)
  }
  return { rows: writes.rows, dropped: writes.dropped }
}

/* --------------------------- What a write wrote --------------------------- */

/**
 * Apply what this device's own command wrote (section 6, H4): a subject held
 * at `from` under the same `access` takes `changed` and `gone` in place and
 * is at `version`; one held at another version asks "since", under another
 * `access` reads whole; one not held is left alone.
 */
export function applyWrote(wrote: readonly Wrote[]): void {
  if (forgotten) return
  /* Only the leader holds the index and asks the server: a follower hands it over. */
  if (mode === 'follower') {
    tell({ kind: 'wrote', wrote: [...wrote] })
    return
  }
  /* Local runs only: what the API published for this write, carried by the fake vendor (`fake-vendor.ts`). */
  const origin = currentClientId()
  fakePublish(wrote.map((entry) => ({ subject: entry.subject, version: entry.version, origin })))
  const inPlace: SubjectsAnswer['subjects'] = []
  /* Who a write brought into view (a new invitation's person, C27.16), as a read names them. */
  const named: SubjectsAnswer['named'] = {}
  for (const entry of wrote) {
    const key = SubjectKey.safeParse(entry.subject)
    if (!key.success) continue
    countWrote(entry.subject, entry.version)
    const held = index.subject(key.data)
    if (held === undefined || held.version >= entry.version) continue
    if (held.access !== entry.access) {
      countReread('access')
      lost(key.data, 'access')
      askWhole.add(key.data)
      wanted.add(key.data)
    } else if (held.version === entry.from) {
      inPlace.push({
        kind: 'since',
        key: key.data,
        version: entry.version,
        access: entry.access,
        changed: entry.changed,
        gone: entry.gone,
      })
      for (const [resource, rows] of Object.entries(entry.named ?? {})) {
        named[resource] = [...(named[resource] ?? []), ...rows]
      }
    } else wanted.add(key.data)
  }
  const epoch = index.epoch
  if (inPlace.length > 0 && epoch !== undefined) {
    apply({ epoch, subjects: inPlace, named })
  }
  changed()
  void pump()
}

/**
 * A command applied with an empty `wrote` (a repeat, applied before) or
 * refused: what it changed is not known here, so every held subject asks "since".
 */
export function askHeldAgain(): void {
  /* Only the leader asks the server: a write made in a follower tells it. */
  if (mode === 'follower') {
    tell({ kind: 'askHeld' })
    return
  }
  for (const key of index.subjects()) wanted.add(key)
  void pump()
}

/** How often a tab looks whether what a command wrote has reached it, and for how long at most. */
const wroteLookMs = 25
const wroteWaitAtMostMs = 10_000

/**
 * Whether this tab holds a written subject at the version written, or no
 * longer needs to: it does not hold it, or it is missing or failed. The
 * marker of every collection that holds the subject's rows says so: each is
 * written in the commit of its rows, here and in a follower alike. In
 * memory (no markers) the leader's own index says.
 */
function wroteHere(entry: Wrote): boolean {
  const key = SubjectKey.safeParse(entry.subject)
  if (!key.success) return true
  if (!holds.has(key.data) && index.subject(key.data) === undefined) return true
  const state = stateOf(key.data)
  if (state.kind === 'missing' || state.kind === 'failed') return true
  const kind = subjectOf(key.data)?.kind
  if (kind === undefined) return true
  let marked = false
  for (const home of markerHomes(kind)) {
    const marker = feedOf(home)?.marker(key.data)
    if (marker === undefined) continue
    marked = true
    if (marker.version < entry.version) return false
  }
  if (marked) return true
  const held = index.subject(key.data)
  return mode !== 'leader' || held === undefined || held.version >= entry.version
}

/**
 * Resolves once this tab holds what a command wrote (`wrote`), so a layer
 * laid over it can go without the screen showing the rows before it for a
 * moment: in a follower tab the rows come from the leader after its
 * outcome. Never later than `wroteWaitAtMostMs`, and never rejects.
 */
export function whenWroteHere(wrote: readonly Wrote[]): Promise<void> {
  const began = Date.now()
  return new Promise((resolve) => {
    function look(): void {
      if (wrote.every(wroteHere) || Date.now() - began >= wroteWaitAtMostMs) resolve()
      else setTimeout(look, wroteLookMs)
    }
    look()
  })
}

/** Rows applied here that the device's file has not made visible yet. */
const notVisibleYet = new Set<Promise<void>>()

/**
 * Resolves once the rows applied here so far are visible. On a device that
 * keeps them, a version's marker is there as it is written but its rows show
 * only once the file has the commit, up to a second later on a busy phone; a
 * layer lifted before then would show the rows from before it. Never later
 * than `wroteWaitAtMostMs`, and never rejects.
 */
export function whenVisibleHere(): Promise<void> {
  const visible = [...notVisibleYet]
  if (visible.length === 0) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, wroteWaitAtMostMs)
    void Promise.allSettled(visible).then(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/** Whether subjects are being read whole after another epoch: the outbox holds meanwhile. */
export function isRereading(): boolean {
  return rereading
}
