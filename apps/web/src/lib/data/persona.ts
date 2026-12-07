import { PlayerId } from '@repo/domain'
import { personas, type Persona } from '@repo/mocks/ids'
import { useSyncExternalStore } from 'react'
import { prototypeEnabled } from './prototype'
import { dismissToast } from './toast-store'
import { cookieValue, viewerCookie } from './wire'

/*
 * Mock-phase stand-in for authentication: the dev screen picks which seeded
 * person the app acts as, either a named persona or any one player by id
 * (logging in as someone of the real group). Replaced by the real session in
 * the backend phase.
 *
 * With the real API (`VITE_PROTOTYPE=0`) none of that applies: the viewer is
 * the player named by the session's `viewer` cookie.
 */

/** Who the viewer is where nobody is signed in: an id no row carries. */
const nobody = PlayerId.parse('signed-out')

const storageKey = 'mock:persona'
const changeEvent = 'mock:persona-change'
/** Stored before a player id, to tell it from a persona's name. */
const playerPrefix = 'player:'

/*
 * The organizer, who is in every seeded group, the real one included (Fut
 * Macacos), until someone else is picked.
 */
const defaultPersona: Persona = 'organizer'

function isPersona(value: string): value is Persona {
  return value in personas
}

/** The stored choice as a string, so `useSyncExternalStore` sees a stable snapshot. */
function read(): string {
  if (!prototypeEnabled) return cookieValue(document.cookie, viewerCookie) ?? ''
  return window.localStorage.getItem(storageKey) ?? defaultPersona
}

export type Viewer = {
  /** The named persona acted as, or `undefined` when logged in as a player picked by id. */
  persona: Persona | undefined
  playerId: PlayerId
}

function viewerOf(stored: string): Viewer {
  if (!prototypeEnabled) {
    const playerId = PlayerId.safeParse(stored)
    return { persona: undefined, playerId: playerId.success ? playerId.data : nobody }
  }
  if (isPersona(stored)) return { persona: stored, playerId: PlayerId.parse(personas[stored]) }
  if (stored.startsWith(playerPrefix)) {
    const playerId = PlayerId.safeParse(stored.slice(playerPrefix.length))
    if (playerId.success) return { persona: undefined, playerId: playerId.data }
  }
  return { persona: defaultPersona, playerId: PlayerId.parse(personas[defaultPersona]) }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  window.addEventListener('storage', onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function write(stored: string): void {
  if (read() !== stored) dismissToast()
  window.localStorage.setItem(storageKey, stored)
  window.dispatchEvent(new Event(changeEvent))
}

export function setPersona(persona: Persona): void {
  write(persona)
}

/** Act as any one player, e.g. someone of the real group. */
export function setActingPlayer(playerId: PlayerId): void {
  write(`${playerPrefix}${playerId}`)
}

/** The acting player's id, for code outside React (the API client, commands). */
export function currentPlayerId(): PlayerId {
  return viewerOf(read()).playerId
}

/** Who the app is acting as. */
export function useViewer(): Viewer {
  const stored = useSyncExternalStore(subscribe, read, () =>
    prototypeEnabled ? defaultPersona : '',
  )
  return viewerOf(stored)
}
