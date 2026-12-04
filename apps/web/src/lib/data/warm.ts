import { preloadAll } from './collections'
import { startRealtime } from './signals'

/**
 * Start loading the app's data now, without waiting for the screen: a route's
 * loader calls it, so the reads travel while the screen's code is still
 * arriving. The screens wait for the same reads (`useReady`) and report a
 * failure, which is why it is swallowed here.
 */
export function warm(): void {
  /* Before the first read, as in `DataBoundary`. */
  startRealtime()
  preloadAll().catch(() => undefined)
}
