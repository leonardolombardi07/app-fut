import { useSyncExternalStore } from 'react'

/* The fragment changes only by loading a page, so there is nothing to listen to. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

function secretOf(): string {
  return window.location.hash.slice(1)
}

/**
 * The secret a link carries in its fragment, which no server sees. Empty
 * while rendering on the server and when the address has none.
 */
export function useFragment(): string {
  return useSyncExternalStore(never, secretOf, () => '')
}
