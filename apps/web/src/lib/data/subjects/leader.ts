/*
 * Which of this browser's tabs leads (docs/design/data-loading.md section 16,
 * decision 12's condition, H2): the one holding a Web Lock, kept until the tab
 * closes, when the next waiting tab takes it. Only the leader will run the
 * subject store and the outbox once rows are kept on the device (D2 pieces 5
 * and 6): until then a tab that does not lead has no other way to get rows,
 * so every tab runs its own store and this gates nothing yet.
 */

const lockName = 'subjects-leader'

let leading = false
let started = false
const listeners = new Set<() => void>()

export function isLeading(): boolean {
  return leading
}

export function onLeading(listener: () => void): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

export function startLeading(): void {
  if (started) return
  started = true
  /* A browser without Web Locks has one tab as far as this app can tell. */
  if (typeof navigator === 'undefined' || !('locks' in navigator)) {
    leading = true
    return
  }
  void navigator.locks.request(lockName, async () => {
    leading = true
    for (const listener of listeners) listener()
    /* Held for the tab's life: the lock goes when the tab does. */
    await new Promise<never>(() => {
      /* Never settled. */
    })
  })
}
