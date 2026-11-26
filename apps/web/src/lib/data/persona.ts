import { PlayerId } from '@repo/domain'
import { personas, type Persona } from '@repo/mocks'
import { useSyncExternalStore } from 'react'
import { clearHistory } from './history'

/*
 * Mock-phase stand-in for authentication: the dev screen picks which seeded
 * person the app acts as. Replaced by the real session in the backend phase.
 */

const storageKey = 'mock:persona'
const changeEvent = 'mock:persona-change'

function isPersona(value: string | null): value is Persona {
  return value !== null && value in personas
}

function read(): Persona {
  const stored = window.localStorage.getItem(storageKey)
  return isPersona(stored) ? stored : 'organizer'
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  window.addEventListener('storage', onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function setPersona(persona: Persona): void {
  if (read() !== persona) clearHistory()
  window.localStorage.setItem(storageKey, persona)
  window.dispatchEvent(new Event(changeEvent))
}

/** The acting player's id, for code outside React (the API client, commands). */
export function currentPlayerId(): PlayerId {
  return PlayerId.parse(personas[read()])
}

export type Viewer = { persona: Persona; playerId: PlayerId }

/** Who the app is acting as. */
export function useViewer(): Viewer {
  const persona = useSyncExternalStore(subscribe, read, () => 'organizer' as const)
  return { persona, playerId: PlayerId.parse(personas[persona]) }
}
