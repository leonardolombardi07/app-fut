import { tell } from './link'

/*
 * A screen's code is neither on the device nor on the server any more: the
 * page runs a release a deploy replaced (`stale-build.ts`). Under the offline
 * worker a plain reload would be answered with the same release again, so the
 * newer one is first fetched and set aside; the reload is then an open, and
 * the worker lets it take over if nothing is waiting and no day is live
 * (docs/design/offline-day.md, section 3).
 */

const installMs = 20_000

function settled(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, installMs)
    function check(): void {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return
      clearTimeout(timer)
      worker.removeEventListener('statechange', check)
      resolve()
    }
    worker.addEventListener('statechange', check)
    check()
  })
}

export async function takeReleaseThenReload(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    await registration?.update()
    const coming = registration?.installing ?? registration?.waiting
    if (coming !== undefined && coming !== null) await settled(coming)
  } catch {
    /* No word from the server: the reload below is answered by the release in use. */
  }
  tell({ kind: 'leaving' })
  /* The worker hears before the navigation: messages and fetches reach it in order. */
  window.location.reload()
}
