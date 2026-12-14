import { useSyncExternalStore } from 'react'

/*
 * A new link pasted into a tab that already shows this page changes only the
 * fragment: the browser does not load the page again, it fires `hashchange`.
 * Read once, the page would go on with the earlier link's secret (C27.19).
 */
function subscribe(changed: () => void): () => void {
  window.addEventListener('hashchange', changed)
  return function unsubscribe() {
    window.removeEventListener('hashchange', changed)
  }
}

function secretOf(): string {
  return window.location.hash.slice(1)
}

/**
 * The secret a link carries in its fragment, which no server sees: the one
 * in the address bar now. Empty while rendering on the server and when the
 * address has none.
 */
export function useFragment(): string {
  return useSyncExternalStore(subscribe, secretOf, () => '')
}
