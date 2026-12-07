import { useSyncExternalStore } from 'react'

/* A narrow panel's view of the next match's sides; a wide panel shows both and never asks. */

export const panelViews = ['list', 'pitch'] as const
export type PanelView = (typeof panelViews)[number]

const storageKey = 'next-match:view'
const listeners = new Set<() => void>()

function read(): PanelView {
  return window.localStorage.getItem(storageKey) === 'pitch' ? 'pitch' : 'list'
}

function onServer(): PanelView {
  return 'list'
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function usePanelView(): PanelView {
  return useSyncExternalStore(subscribe, read, onServer)
}

export function setPanelView(next: PanelView): void {
  window.localStorage.setItem(storageKey, next)
  for (const listener of listeners) listener()
}
