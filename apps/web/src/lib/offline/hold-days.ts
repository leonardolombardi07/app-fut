import { subjectKey } from '@repo/domain'
import { hold, onStore, stateOf } from '@/lib/data/subjects/store'
import { heldDays, onHeldDays, releaseDay } from './held-days'

/*
 * A held day's rows stay on the device (docs/design/offline-day.md, section
 * 5). The subject store lets a subject go thirty seconds after no screen
 * shows it, and at start for what nothing holds: so the app itself holds a
 * held day's subject, its group's core and the reader's own, from the start
 * of every page until the day is finished. Opening them here also asks what
 * changed since, so a day is caught up at every open before kick-off.
 *
 * Loaded on demand by the `/app` layout, and only once a day is held: it
 * starts the subject store.
 */

let asked = false

/**
 * Ask the browser not to clear what the site keeps. Granted without a
 * question where the app is installed or used often; where it is refused the
 * day is still kept, and can be cleared under pressure.
 */
function keepStorage(): void {
  if (asked) return
  if (!('storage' in navigator) || typeof navigator.storage.persist !== 'function') return
  asked = true
  /* The answer is read where it is shown (the queue's sheet asks `persisted()`). */
  navigator.storage.persist().catch(() => undefined)
}

/** Hold what the account's held days need, as the list changes; the returned function lets all go. */
export function holdHeldDays(account: string): () => void {
  const letGo = new Map<string, () => void>()
  function reconcile(): void {
    const days = heldDays(account)
    const wanted = new Set(days.map((day) => day.sessionId))
    for (const [sessionId, release] of letGo) {
      if (wanted.has(sessionId)) continue
      release()
      letGo.delete(sessionId)
    }
    for (const day of days) {
      if (letGo.has(day.sessionId)) continue
      const releases = [
        hold(subjectKey('day', day.sessionId)),
        hold(subjectKey('core', day.groupId)),
        hold(subjectKey('me', account)),
      ]
      letGo.set(day.sessionId, () => {
        for (const release of releases) release()
      })
    }
    if (days.length > 0) keepStorage()
  }
  reconcile()
  const stop = onHeldDays(reconcile)
  /*
   * A day the server says is not there, or not this reader's any more (they
   * were removed from the group, the hire fell through, the day was deleted):
   * nothing of it stays held, live or not, so its faces go and it no longer
   * keeps a new release waiting. Another access is still theirs to see.
   */
  function letLostGo(): void {
    for (const day of heldDays(account)) {
      if (stateOf(subjectKey('day', day.sessionId)).kind === 'missing') {
        releaseDay(account, day.sessionId)
      }
    }
  }
  /* By its state, not by the moment it is lost: a day held after the answer came is let go too. */
  const stopLosses = onStore(letLostGo)
  letLostGo()
  /* Another tab held or finished a day. */
  window.addEventListener('storage', reconcile)
  return function letAllGo() {
    stop()
    stopLosses()
    window.removeEventListener('storage', reconcile)
    for (const release of letGo.values()) release()
    letGo.clear()
  }
}
