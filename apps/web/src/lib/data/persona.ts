import { PersonId, PlayerId, type GroupId } from '@repo/domain'
import { personas, type Persona } from '@repo/mocks/ids'
import { createContext, useMemo, useSyncExternalStore } from 'react'
import { pickedGroupId } from './current-group'
import { prototypeEnabled } from './prototype'
import { subjectCollections } from './subjects/collections'
import { dismissToast } from './toast-store'
import { cookieValue, viewerCookie } from '@repo/domain/wire'

/*
 * In the prototype the dev screen picks a seeded person: a named persona or
 * any one player by id. With the real API (`VITE_PROTOTYPE=0`) it is the
 * player named by the session's `viewer` cookie.
 */

/** Who the viewer is where nobody is signed in: an id no row carries. */
const nobody = PlayerId.parse('signed-out')

const storageKey = 'mock:persona'
const changeEvent = 'mock:persona-change'
/** Stored before a player id, to tell it from a persona's name. */
const playerPrefix = 'player:'

/** The organizer, who is in every seeded group, until someone else is picked. */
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
  /**
   * Who they are in the page's group (`PageGroup`), else the group picked: their Player there. A person has one
   * per group (docs/design/person-player.md), so outside that group, or in
   * none, it is the account's own id, which their first Player keeps.
   */
  playerId: PlayerId
  /** The account's own id: their Person's, the one a code, a profile and a sign-in name. */
  accountId: PlayerId
  /** Who they are in any group: for screens across groups (their week, their invitations). */
  playerInGroup: (groupId: string | undefined) => PlayerId
}

export type Account = Omit<Viewer, 'playerId' | 'playerInGroup'>

function accountOf(stored: string): Account {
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

/**
 * The account's Player in a group: the one linked to its Person there, read
 * from the account's own subject (`me`), which the shell waits for before any
 * screen can write (`useViewer`), else the account's own id.
 */
function playerIn(accountId: PlayerId, groupId: string | null): PlayerId {
  if (groupId === null) return accountId
  const personId = PersonId.parse(accountId)
  for (const player of subjectCollections().players?.values() ?? []) {
    if (player.personId === personId && player.groupId === groupId) return player.id
  }
  return accountId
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

export function setActingPlayer(playerId: PlayerId): void {
  write(`${playerPrefix}${playerId}`)
}

/** The account acting, for code outside React (the API client's header). */
export function currentPlayerId(): PlayerId {
  return accountOf(read()).accountId
}

/**
 * For an optimistic row of a group (`recordedBy`, `createdBy`): who the
 * server will record there. Without the group, the one picked: where the
 * viewer acts.
 */
export function currentPlayerIdIn(groupId: string | null = pickedGroupId()): PlayerId {
  return playerIn(currentPlayerId(), groupId)
}

/**
 * The group a page belongs to when its address names something of a group
 * (a pelada, a championship) rather than the group: set by the shell, around
 * the screen and its side panel. Who the viewer is there follows it, not the
 * group picked, which a pelada or championship opened by link leaves as it was.
 * `null` on an open championship, which is no group's.
 */
export const PageGroup = createContext<GroupId | null | undefined>(undefined)

/** The account acting and the persona picked, as the page knows them now. */
export function useAccount(): Account {
  const stored = useSyncExternalStore(subscribe, read, () =>
    prototypeEnabled ? defaultPersona : '',
  )
  return useMemo(() => accountOf(stored), [stored])
}
