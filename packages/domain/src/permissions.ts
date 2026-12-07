import { type MemberRole } from './group'

/*
 * One entry point for authorization. The UI calls it to hide or disable
 * actions; the API will call the same function to enforce them.
 */

export const actions = [
  'session.answer',
  'session.manage',
  'board.operate',
  'roster.edit',
  'ledger.view',
  'ledger.edit',
  'policy.edit',
  /* Name, icon and colour: how the group shows itself to everyone in it. */
  'group.edit',
  'ratings.edit',
  /* Who to keep together or apart is sensitive: organizers only. */
  'ties.view',
  'ties.edit',
  /* Who reviewed whom, with every score: organizers only, to answer for them (architecture.md 26). */
  'reviews.view',
  'competition.manage',
  'call.manage',
  /* Adding photos and videos of a pelada or championship, and notes on them. */
  'media.add',
  /* Editing and removing anyone's media and notes, not only one's own. */
  'media.manage',
] as const
export type Action = (typeof actions)[number]

/** A person's standing in a group. `outsider` has no membership at all. */
export type Standing = MemberRole | 'outsider'

const allowed: Record<Standing, readonly Action[]> = {
  admin: actions,
  member: ['session.answer', 'media.add'],
  guest: ['session.answer', 'media.add'],
  outsider: [],
}

export function can(standing: Standing, action: Action): boolean {
  return allowed[standing].includes(action)
}
