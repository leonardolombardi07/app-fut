import { randomBytes } from 'node:crypto'
import { timeOrderedId, timeOrderedIdRandomBytes } from '@repo/domain'

/**
 * A new entity's id, as the API mints it: time-ordered (architecture.md
 * section 5). Command ids, request ids and epochs stay random.
 */
export function newEntityId(): string {
  return timeOrderedId(Date.now(), [...randomBytes(timeOrderedIdRandomBytes)])
}
