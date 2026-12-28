import { socketGraceMs, untoldBySocket, type Moved } from '@repo/domain'
import { countDeaf } from './subjects/counters'

/*
 * One way in for everything live (docs/design/data-loading.md section 17):
 * "this subject is now at this version". The poll's `moved` (`signals.ts`),
 * a vendor's signals once a socket is open, and a command's `wrote` (the
 * outbox, D2) call `heard`; what holds a subject or an answer that reads one
 * listens with `onHeard`. Versions only rise: a version already heard, from
 * any source, is not told twice. Outside React: screens never read it.
 */

/** What listeners are told: the subjects that moved, or that anything held may have. */
export type Heard = { kind: 'moved'; moved: readonly Moved[] } | { kind: 'everything' }

type Listener = (heard: Heard) => void

const listeners = new Set<Listener>()

/** The highest version heard of each subject: a lower or equal one is old news. */
const versions = new Map<string, number>()

/** Heard within `gatherFor` of each other: told as one. */
let pending: Map<string, number> | 'everything' | undefined
let timer: ReturnType<typeof setTimeout> | undefined

/** Signals this close together are one turn of asking, as `signals.ts` gathers its lists. */
const gatherFor = 60

function tell(): void {
  timer = undefined
  const told = pending
  pending = undefined
  if (told === undefined) return
  const heard: Heard =
    told === 'everything'
      ? { kind: 'everything' }
      : {
          kind: 'moved',
          moved: [...told].map(([subject, version]) => ({ subject, version })),
        }
  for (const listener of listeners) {
    /* One listener failing must not keep the others from hearing. */
    try {
      listener(heard)
    } catch (error) {
      console.error('A live listener failed', error)
    }
  }
}

function soon(): void {
  timer ??= setTimeout(tell, gatherFor)
}

/** These subjects are at these versions. */
export function heard(moved: readonly Moved[]): void {
  let any = false
  for (const one of moved) {
    if (one.version <= (versions.get(one.subject) ?? -1)) continue
    versions.set(one.subject, one.version)
    any = true
    if (pending === 'everything') continue
    pending ??= new Map()
    pending.set(one.subject, one.version)
  }
  if (any) soon()
}

/**
 * Anything held may have moved (the store was replaced, or the poll could not
 * say what moved): every listener asks again for all it holds.
 */
export function heardEverything(): void {
  versions.clear()
  pending = 'everything'
  soon()
}

/** Listen; answers how to stop. */
export function onHeard(listener: Listener): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

/*
 * The vendor's socket and whether it is trusted (section 17, the pace rule
 * and "A deaf socket"): the poll is fast while no socket is open or the one
 * open is deaf, and only the fallback while one is open and telling (a page at
 * rest asks seldom either way, `pace.ts`). Deaf is kept across reconnects (a
 * new token does not make a refused vendor key work); only something the
 * socket tells clears it.
 */
let socketOpen = false
let deaf = false
/** The highest version the socket told of each subject, this page's own writes included. */
const toldBySocket = new Map<string, number>()
/** The feed's head from which the socket covered every move; unset until a poll asked after `coverageFrom`. */
let coveredAfter: number | undefined
/** When coverage last started (the socket subscribed, or told again after being deaf): an earlier poll does not judge it. */
let coverageFrom = 0

type SocketState = 'none' | 'open' | 'deaf'
const stateListeners = new Set<() => void>()

/** For the proof screens: whether a socket is open, and whether it is deaf. */
export function socketState(): SocketState {
  if (!socketOpen) return 'none'
  return deaf ? 'deaf' : 'open'
}

/** Listen to `socketState`; answers how to stop. */
export function onSocketState(listener: () => void): () => void {
  stateListeners.add(listener)
  return function stop() {
    stateListeners.delete(listener)
  }
}

function stateChanged(): void {
  for (const listener of stateListeners) listener()
}

/** Whether the poll may slow down: a socket is open and has not been found deaf. */
export function liveSocketTells(): boolean {
  return socketOpen && !deaf
}

/** The vendor's adapter says when its socket is subscribed and when it closes. */
export function setLiveSocket(open: boolean): void {
  if (open) coverageFrom = Date.now()
  /* Whatever moved between two connections was not the socket's to tell. */
  coveredAfter = undefined
  if (socketOpen === open) return
  socketOpen = open
  stateChanged()
}

/** The socket told this subject at this version (this page's own writes too: an echo proves delivery). */
export function socketTold(subject: string, version: number): void {
  if (version > (toldBySocket.get(subject) ?? -1)) toldBySocket.set(subject, version)
  if (!deaf) return
  deaf = false
  /* Heard again: judged afresh from here, not on what moved while it was deaf. */
  coverageFrom = Date.now()
  coveredAfter = undefined
  stateChanged()
}

/**
 * The poll answered, asked at `askedAt`, up to the feed's head `seq`, with
 * the subjects that moved, or `undefined` when it could not say (`everything`,
 * a restored store, an API from before subjects): versions may have started
 * over, so what the socket told is forgotten and coverage starts again.
 */
export function pollAnswered(
  askedAt: number,
  seq: number,
  moved: readonly Moved[] | undefined,
): void {
  if (!socketOpen) return
  if (moved === undefined) {
    toldBySocket.clear()
    coveredAfter = askedAt >= coverageFrom ? seq : undefined
    return
  }
  /* The first answer asked after the socket subscribed only says where its coverage starts. */
  if (coveredAfter === undefined) {
    if (askedAt >= coverageFrom) coveredAfter = seq
    return
  }
  if (deaf) return
  const from = coveredAfter
  const since = coverageFrom
  const untold = untoldBySocket(moved, toldBySocket, from)
  if (untold.length === 0) return
  setTimeout(() => {
    /* Closed or reconnected meanwhile: another connection is judged on its own. */
    if (deaf || !socketOpen || coverageFrom !== since) return
    if (untoldBySocket(untold, toldBySocket, from).length === 0) return
    deaf = true
    countDeaf()
    stateChanged()
  }, socketGraceMs)
}

/* A hot reload makes this module again: nothing old may tell the new listeners. */
import.meta.hot?.dispose(() => {
  if (timer !== undefined) clearTimeout(timer)
})
