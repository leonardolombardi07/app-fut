import { subjectKey, type SubjectKey } from '@repo/domain'
import { subjectCollections } from './collections'
import { onStore, prefetch, stateOf } from './store'

/*
 * Reading ahead (data-loading.md section 10, "Opening a day or championship
 * the first time"): one request, started before the tap lands. On intent, a
 * link to a day or a championship asks for its subject when the pointer comes
 * over it, a finger touches it or it takes the focus; when the page is idle
 * after a group's core is in, the days and championships a person most likely
 * opens next are asked. Both go through `prefetch`, which keeps what it read
 * a few minutes and at most a handful of subjects.
 */

/** What a link to a subject spreads on itself to read it ahead. */
export type IntentProps = {
  onPointerEnter: () => void
  onTouchStart: () => void
  onFocus: () => void
}

/** Props that read `key` ahead the moment someone shows they may open it. */
export function intentProps(key: SubjectKey): IntentProps {
  function ahead(): void {
    prefetch(key)
  }
  return { onPointerEnter: ahead, onTouchStart: ahead, onFocus: ahead }
}

/**
 * The subjects a group's home most likely leads to, read from its core: the
 * day being played, else the next one; the latest finished day; and every
 * championship running. Pure over the rows the device holds.
 */
export function likelyNext(groupId: string, nowMs: number): SubjectKey[] {
  const collections = subjectCollections()
  const sessions = (collections.sessions?.toArray ?? []).filter((row) => row.groupId === groupId)
  const live = sessions.find((row) => row.status === 'live')
  const next = sessions
    .filter((row) => row.status === 'scheduled' && Date.parse(row.startsAt) >= nowMs)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0]
  const finished = sessions
    .filter((row) => row.status === 'finished')
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))[0]
  const running = (collections.competitions?.toArray ?? [])
    .filter((row) => row.groupId === groupId && row.status === 'running')
    .map((row) => subjectKey('cup', row.id))
  const days = [live ?? next, finished].flatMap((row) =>
    row === undefined ? [] : [subjectKey('day', row.id)],
  )
  return [...days, ...running.sort()]
}

/** Run when the page has nothing else to do; a timer where the browser has no idle callback. */
function whenIdle(work: () => void): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(work, { timeout: 5000 })
  } else {
    window.setTimeout(work, 1000)
  }
}

/** The core version each group was last read ahead from: a newer core reads ahead again. */
const readAheadAt = new Map<string, number>()

/**
 * Once a group's core is ready, and again each time it moves, read ahead
 * what its home most likely leads to, when the page is idle. Returns the
 * function that stops listening.
 */
export function readAheadAround(groupId: string): () => void {
  const core = subjectKey('core', groupId)
  function look(): void {
    const state = stateOf(core)
    if (state.kind !== 'ready') return
    if (readAheadAt.get(groupId) === state.version) return
    readAheadAt.set(groupId, state.version)
    whenIdle(() => {
      for (const key of likelyNext(groupId, Date.now())) prefetch(key)
    })
  }
  look()
  return onStore(look)
}
