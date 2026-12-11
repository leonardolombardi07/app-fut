import { useSyncExternalStore } from 'react'

/*
 * Where the people waiting stand beside the pitches on a wide screen: a
 * column at the side, or a row above them so the pitches take the whole
 * width (three across). A view of this person on this device, kept for every
 * board, as the zoom is. Narrow screens always have the row.
 */

export type WaitingLayout = 'column' | 'row'

const storageKey = 'board:waiting'
const listeners = new Set<() => void>()

function read(): WaitingLayout {
  return window.localStorage.getItem(storageKey) === 'row' ? 'row' : 'column'
}

function onServer(): WaitingLayout {
  return 'column'
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useWaitingLayout(): WaitingLayout {
  return useSyncExternalStore(subscribe, read, onServer)
}

export function setWaitingLayout(next: WaitingLayout): void {
  if (next === 'column') window.localStorage.removeItem(storageKey)
  else window.localStorage.setItem(storageKey, next)
  for (const listener of listeners) listener()
}
