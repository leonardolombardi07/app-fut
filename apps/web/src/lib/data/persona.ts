import { PersonId, type GroupId, type PlayerId } from '@repo/domain'
import { type Persona } from '@repo/mocks/ids'
import { createContext, useMemo, useSyncExternalStore } from 'react'
import {
  accountOf,
  changeEvent,
  currentPlayerId,
  defaultPersona,
  playerPrefix,
  read,
  storageKey,
  subscribe,
  type Account,
} from './account'
import { pickedGroupId } from './current-group'
import { prototypeEnabled } from './prototype'
import { subjectCollections } from './subjects/collections'
import { dismissToast } from './toast-store'

export { currentPlayerId, type Account } from './account'

export type Viewer = Account & {
  /**
   * Who they are in the page's group (`PageGroup`), else the group picked: their Player there. A person has one
   * per group (docs/design/person-player.md), so outside that group, or in
   * none, it is the account's own id, which their first Player keeps.
   */
  playerId: PlayerId
  /** Who they are in any group: for screens across groups (their week, their invitations). */
  playerInGroup: (groupId: string | undefined) => PlayerId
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
