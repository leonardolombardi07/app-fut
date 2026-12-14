import { membershipOfPlayer, PersonId, subjectKey, type PlayerId } from '@repo/domain'
import { subjectCollections } from './subjects/collections'
import { onStore, stateOf } from './subjects/store'

/**
 * Where the account stands, as its own subject (`me`) has it on this device:
 * the version of that subject and the role held in each group the account is
 * a member of. For code outside React that must act when a standing ends or
 * changes (the keeper of kept answers); screens read `useViewer` and the
 * memberships.
 */
export type OwnStanding = { version: number; roles: Record<string, string> }

/** `undefined` until the account's own subject is on the device. */
export function ownStanding(accountId: PlayerId): OwnStanding | undefined {
  const state = stateOf(subjectKey('me', accountId))
  if (state.kind !== 'ready') return undefined
  const personId = PersonId.parse(accountId)
  const roles: Record<string, string> = {}
  for (const player of subjectCollections().players?.values() ?? []) {
    if (player.personId !== personId) continue
    const membership = membershipOfPlayer(player)
    if (membership !== undefined) roles[membership.groupId] = membership.role
  }
  return { version: state.version, roles }
}

/** The version of the account's own subject here, cheaply: `undefined` until it is on the device. */
export function ownVersion(accountId: PlayerId): number | undefined {
  const state = stateOf(subjectKey('me', accountId))
  return state.kind === 'ready' ? state.version : undefined
}

/** Told on every change of the store: compare `ownStanding` to know whether it moved. */
export function onOwnStanding(listener: () => void): () => void {
  return onStore(listener)
}
