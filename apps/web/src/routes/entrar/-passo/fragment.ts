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

/** Not read yet: on the server, or while hydrating from what it drew. */
function unread(): null {
  return null
}

/**
 * The secret a link carries in its fragment, which no server sees: the one
 * in the address bar now, empty when the address has none, `null` until the
 * address has been read (a page must not call a link incomplete before it
 * has looked).
 */
export function useFragment(): string | null {
  return useSyncExternalStore(subscribe, secretOf, unread)
}
