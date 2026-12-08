import { type GroupId, type PlayerId, type Standing } from '@repo/domain'
import { type Db } from './db'

/**
 * A person's standing in a group: the one rule every command handler
 * (`backend.ts`) and every named query (`queries.ts`) decides by.
 */
export function standingIn(db: Db, groupId: GroupId, playerId: PlayerId | undefined): Standing {
  if (playerId === undefined) return 'outsider'
  const membership = db
    .rows('memberships')
    .find((row) => row.groupId === groupId && row.playerId === playerId)
  return membership?.role ?? 'outsider'
}
