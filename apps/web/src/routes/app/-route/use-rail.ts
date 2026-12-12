import { useSyncExternalStore } from 'react'

/* Kept on this device; until someone chooses, a desktop shows labels and a tablet only icons. */

const storageKey = 'nav:rail'
const wide = '(min-width: 64rem)'
type Choice = 'open' | 'closed'

const listeners = new Set<() => void>()

function stored(): Choice | undefined {
  const value = window.localStorage.getItem(storageKey)
  return value === 'open' || value === 'closed' ? value : undefined
}

function snapshot(): boolean {
  const choice = stored()
  return choice === undefined ? window.matchMedia(wide).matches : choice === 'open'
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const media = window.matchMedia(wide)
  media.addEventListener('change', listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    media.removeEventListener('change', listener)
    window.removeEventListener('storage', listener)
  }
}

export function useRail(): { open: boolean; toggle: () => void } {
  const open = useSyncExternalStore(subscribe, snapshot, () => true)
  return {
    open,
    toggle() {
      window.localStorage.setItem(storageKey, open ? 'closed' : 'open')
      for (const listener of listeners) listener()
    },
  }
}

/**
 * Whether the rail is open, or `undefined` where that cannot be known yet: on
 * the server, which draws the skeleton into the page, and while the page
 * hydrates. There the skeleton leaves it to the width, as `snapshot` does.
 */
export function useRailKnown(): boolean | undefined {
  return useSyncExternalStore(subscribe, snapshot, () => undefined)
}
