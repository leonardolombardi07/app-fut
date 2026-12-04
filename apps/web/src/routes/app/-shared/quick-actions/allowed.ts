import { type LedgerAccess } from '@repo/domain'
import { type useStanding } from '@/lib/data'

type Can = ReturnType<typeof useStanding>['can']

/** Every quick action, in the order they are offered. */
export const quickActionIds = ['session', 'person', 'championship', 'expense', 'invite'] as const
export type QuickActionId = (typeof quickActionIds)[number]

/**
 * Which quick actions someone may take, by the same permission each one's own
 * screen checks. Kept apart from the menu so the home's skeleton can leave
 * room for exactly as many as will come.
 */
export function allowedQuickActions(can: Can, access: LedgerAccess): readonly QuickActionId[] {
  const allowed: Record<QuickActionId, boolean> = {
    session: can('session.manage'),
    person: can('roster.edit'),
    championship: can('competition.manage'),
    expense: access.manage,
    /* Invites are made beside the list of links already out, by whoever runs the peladas. */
    invite: can('session.manage'),
  }
  return quickActionIds.filter((id) => allowed[id])
}
