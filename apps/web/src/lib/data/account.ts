import { PlayerId } from '@repo/domain'
import { personas, type Persona } from '@repo/mocks/ids'
import { cookieValue, viewerCookie } from '@repo/domain/wire'
import { prototypeEnabled } from './prototype'

/*
 * Who is signed in, and nothing more: what the first script may read (the
 * `/app` route's loader) without the data layer. Who they are in a group is
 * `persona.ts`'s, which reads the subject store.
 *
 * In the prototype the dev screen picks a seeded person: a named persona or
 * any one player by id. With the real API (`VITE_PROTOTYPE=0`) it is the
 * player named by the session's `viewer` cookie.
 */

/** Who the viewer is where nobody is signed in: an id no row carries. */
const nobody = PlayerId.parse('signed-out')

export const storageKey = 'mock:persona'
export const changeEvent = 'mock:persona-change'
/** Stored before a player id, to tell it from a persona's name. */
export const playerPrefix = 'player:'

/** The organizer, who is in every seeded group, until someone else is picked. */
export const defaultPersona: Persona = 'organizer'

function isPersona(value: string): value is Persona {
  return value in personas
}

/** The stored choice as a string, so `useSyncExternalStore` sees a stable snapshot. */
export function read(): string {
  if (!prototypeEnabled) return cookieValue(document.cookie, viewerCookie) ?? ''
  return window.localStorage.getItem(storageKey) ?? defaultPersona
}

export type Account = {
  /** The named persona acted as, or `undefined` when logged in as a player picked by id. */
  persona: Persona | undefined
  /** The account's own id: their Person's, the one a code, a profile and a sign-in name. */
  accountId: PlayerId
}

export function accountOf(stored: string): Account {
  if (!prototypeEnabled) {
    const playerId = PlayerId.safeParse(stored)
    return { persona: undefined, accountId: playerId.success ? playerId.data : nobody }
  }
  if (isPersona(stored)) return { persona: stored, accountId: PlayerId.parse(personas[stored]) }
  if (stored.startsWith(playerPrefix)) {
    const playerId = PlayerId.safeParse(stored.slice(playerPrefix.length))
    if (playerId.success) return { persona: undefined, accountId: playerId.data }
  }
  return { persona: defaultPersona, accountId: PlayerId.parse(personas[defaultPersona]) }
}

export function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  window.addEventListener('storage', onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** The account acting, for code outside React (the API client's header). */
export function currentPlayerId(): PlayerId {
  return accountOf(read()).accountId
}
