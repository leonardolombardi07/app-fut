import { useSyncExternalStore } from 'react'

/*
 * A preference of this browser, not shared data: someone in several groups
 * picks one at a time.
 */

const storageKey = 'ui:group'
const changeEvent = 'ui:group-change'

function read(): string | null {
  return window.localStorage.getItem(storageKey)
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  window.addEventListener('storage', onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function setCurrentGroup(groupId: string): void {
  window.localStorage.setItem(storageKey, groupId)
  window.dispatchEvent(new Event(changeEvent))
}

/** It may no longer be one of the viewer's. */
export function usePickedGroupId(): string | null {
  return useSyncExternalStore(subscribe, read, () => null)
}
