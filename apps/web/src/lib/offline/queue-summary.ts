import { useSyncExternalStore } from 'react'
import { reportCaught } from '@/lib/telemetry'

/*
 * What the shell shows of the outbox on every screen: how many actions wait
 * to be sent and how many were never sent (docs/design/offline-day.md,
 * section 6). Counted from what the device keeps, which every tab shares, so
 * a tab that made none of them says the same. The outbox and its storage load
 * on demand: the shell carries no part of them.
 */

export type QueueSummary = {
  /** Made with no connection (or just now) and still to send. */
  waiting: number
  /** Kept more than thirty days without being sent: the person sends them again or discards them. */
  notSent: number
}

const nothing: QueueSummary = { waiting: 0, notSent: 0 }
let current = nothing
let counted = false
const listeners = new Set<() => void>()

function publish(next: QueueSummary): void {
  /* The first count is news even when it finds nothing: until it, nobody knew. */
  const first = !counted
  counted = true
  if (!first && next.waiting === current.waiting && next.notSent === current.notSent) return
  current = next
  for (const listener of listeners) listener()
}

export function queueSummary(): QueueSummary {
  return current
}

/** Whether the device's outbox was read yet: before that the summary says nothing of it. */
export function queueCounted(): boolean {
  return counted
}

export function onQueueSummary(listener: () => void): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

export function useQueueSummary(): QueueSummary {
  return useSyncExternalStore(onQueueSummary, queueSummary, () => nothing)
}

let counting: string | undefined
let recount: (() => void) | undefined

/**
 * Count what the account has waiting, now and whenever this tab's outbox
 * changes or the page comes back in front (another tab may have sent it).
 */
export function startQueueSummary(account: string): void {
  if (counting === account) {
    recount?.()
    return
  }
  counting = account
  counted = false
  void Promise.all([
    import('@/lib/data/subjects/outbox-storage'),
    import('@/lib/data/subjects/outbox'),
  ]).then(([storage, outbox]) => {
    let asked = 0
    function count(): void {
      const mine = (asked += 1)
      storage.waitingFor(account).then((all) => {
        /* A later count may answer first. */
        if (mine !== asked || counting !== account) return
        const now = Date.now()
        const notSent = all.filter((waiting) => storage.isNotSent(waiting, now)).length
        publish({ waiting: all.length - notSent, notSent })
      }, reportCaught)
    }
    recount = count
    outbox.onOutbox(count)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) count()
    })
    count()
  }, reportCaught)
}
