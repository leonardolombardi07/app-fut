import { useSyncExternalStore } from 'react'

/*
 * How "Por partida" is drawn where there is room for both: shirts by matches
 * in a table, or one card per match. A view of this person's, kept on this
 * device; a narrow screen shows the cards and never asks.
 */

export const dayLayouts = ['table', 'cards'] as const
export type DayLayout = (typeof dayLayouts)[number]

const storageKey = 'teams-day:layout'
const listeners = new Set<() => void>()

function read(): DayLayout {
  return window.localStorage.getItem(storageKey) === 'cards' ? 'cards' : 'table'
}

function onServer(): DayLayout {
  return 'table'
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useDayLayout(): DayLayout {
  return useSyncExternalStore(subscribe, read, onServer)
}

export function setDayLayout(next: DayLayout): void {
  window.localStorage.setItem(storageKey, next)
  for (const listener of listeners) listener()
}
