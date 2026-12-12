import {
  competitionTimeZone,
  defaultTimeZone,
  groupTimeZone,
  type CompetitionId,
  type GroupId,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { useCompetition, useGroup } from '@/lib/data'
import { ClockProvider } from '@/lib/intl'

/**
 * The clock a page shows its dates and times on: a championship's own
 * (`Competition.timeZone`, the one its dates, hours and scheduling are read
 * on) on its pages and in its side panel; its group's (`Group.timeZone`) on a
 * group's or pelada's page; else the app's default. On a page across groups
 * (Voce, Descobrir) each item sits on its own clock instead (`ItemClock`,
 * C25.16).
 */
export function PageClock({
  groupId,
  competitionId,
  children,
}: {
  groupId: GroupId | undefined
  competitionId: CompetitionId | undefined
  children: ReactNode
}) {
  if (competitionId !== undefined) {
    return <CompetitionClock competitionId={competitionId}>{children}</CompetitionClock>
  }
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

function CompetitionClock({
  competitionId,
  children,
}: {
  competitionId: CompetitionId
  children: ReactNode
}) {
  const competition = useCompetition(competitionId)
  return (
    <ClockProvider
      timeZone={competition === undefined ? defaultTimeZone : competitionTimeZone(competition)}
    >
      {children}
    </ClockProvider>
  )
}
