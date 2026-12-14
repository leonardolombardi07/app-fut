/*
 * A tab left open across a deploy still names the old build's files: the code
 * of a screen or of an on-demand piece it has not fetched yet is gone from the
 * server, and importing it fails. The page then loads again, once, to get the
 * new build; a second failure soon after is a real one and is left to the
 * error boundary.
 */

const storageKey = 'stale-build:reloaded-at'
/** Long enough to cover the reload itself, short enough that a later deploy reloads again. */
const quietMs = 30_000

/** Loads the page again unless it just did. Returns whether it is reloading. */
export function reloadForNewBuild(): boolean {
  if (typeof window === 'undefined') return false
  /* Offline, the import failed for want of a signal: a reload would lose the page. */
  if (!window.navigator.onLine) return false
  try {
    const last = Number(window.sessionStorage.getItem(storageKey) ?? 0)
    if (Date.now() - last < quietMs) return false
    window.sessionStorage.setItem(storageKey, String(Date.now()))
  } catch {
    /* No storage (private mode): reloading could loop, so do not. */
    return false
  }
  /*
   * Under the offline worker a reload is answered from the device with the
   * same release: the newer one is fetched first (docs/design/offline-day.md).
   * That code is part of what the worker keeps, so it loads without the server.
   */
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller !== null) {
    void import('./offline/take-release').then(
      (module) => module.takeReleaseThenReload(),
      () => {
        window.location.reload()
      },
    )
    return true
  }
  window.location.reload()
  return true
}

let watching = false

/** Vite reports a route's code that failed to load on `window`; reload for it too. */
export function watchForNewBuild(): void {
  if (typeof window === 'undefined' || watching) return
  watching = true
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewBuild()) event.preventDefault()
  })
}
