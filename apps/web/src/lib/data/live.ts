import { type Moved } from '@repo/domain'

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
 * Whether a vendor's socket is open (section 17, the pace rule): the poll is
 * fast while none is, and only the fallback while one is. No vendor is
 * configured yet, so nothing opens one.
 */
let socketOpen = false

export function liveSocketOpen(): boolean {
  return socketOpen
}

/** The vendor's adapter says when its socket opens and closes. */
export function setLiveSocket(open: boolean): void {
  socketOpen = open
}

/* A hot reload makes this module again: nothing old may tell the new listeners. */
import.meta.hot?.dispose(() => {
  if (timer !== undefined) clearTimeout(timer)
})
