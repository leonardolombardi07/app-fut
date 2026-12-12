import { defaultTimeZone, groupTimeZone, type GroupId } from '@repo/domain'
import { type ReactNode } from 'react'
import { useGroup } from '@/lib/data'
import { ClockProvider } from '@/lib/intl'

/**
 * The clock a page shows its dates and times on: its group's (`Group.timeZone`)
 * on a group's, pelada's or championship's page and in its side panel, else
 * the app's default. On a page across groups (Voce, Descobrir) each item sits
 * on its own group's clock instead (`ItemClock`, C25.16).
 */
export function PageClock({
  groupId,
  children,
}: {
  groupId: GroupId | undefined
  children: ReactNode
}) {
  return groupId === undefined ? (
    <ClockProvider timeZone={defaultTimeZone}>{children}</ClockProvider>
  ) : (
    <GroupClock groupId={groupId}>{children}</GroupClock>
  )
}

function GroupClock({ groupId, children }: { groupId: GroupId; children: ReactNode }) {
  const group = useGroup(groupId)
  return <ClockProvider timeZone={groupTimeZone(group)}>{children}</ClockProvider>
}
