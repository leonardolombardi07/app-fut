import { useSyncExternalStore } from 'react'

/*
 * What the shell shows of the upload queue on every screen: one line, from
 * a store that imports nothing at run time, so the shell carries no part of
 * the queue (`upload-queue.ts` writes here; architecture.md 19, as the
 * toast store does).
 */

export type UploadSummary = {
  /** Files in the batches still on screen: sent, on their way, waiting or failed. */
  total: number
  done: number
  failed: number
  /** Still to send: waiting or on their way. */
  pending: number
  /** When the queue waits out the API's limit: the time it starts again. */
  resumesAt: number | undefined
}

let current: UploadSummary | undefined
const listeners = new Set<() => void>()

/** `undefined` when there is nothing to show. */
export function publishUploadSummary(next: UploadSummary | undefined): void {
  if (same(next, current)) return
  current = next
  for (const listener of listeners) listener()
}

function same(a: UploadSummary | undefined, b: UploadSummary | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return (
    a.total === b.total &&
    a.done === b.done &&
    a.failed === b.failed &&
    a.pending === b.pending &&
    a.resumesAt === b.resumesAt
  )
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useUploadSummary(): UploadSummary | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
}
