import { type CompetitionId, type GroupId } from '@repo/domain'
import { createContext, use, type ReactNode } from 'react'
import { ClockProvider } from '@/lib/intl'

/**
 * On a list of days across groups (a career): which clock each group's days
 * are on, and the group of a championship. Absent: one group's page, whose
 * own clock is the page's (`PageClock`).
 */
export type DayClocks = {
  zoneOf: (groupId: GroupId) => string
  groupOfCompetition: (competitionId: CompetitionId) => GroupId | undefined
}

const Clocks = createContext<DayClocks | undefined>(undefined)

/** Given by a page across groups; a side panel it opens gets it again, as panels mount apart. */
export function DayClocksProvider({
  value,
  children,
}: {
  value: DayClocks | undefined
  children: ReactNode
}) {
  return <Clocks value={value}>{children}</Clocks>
}

export function useDayClocks(): DayClocks | undefined {
  return use(Clocks)
}

/** One day on its own group's clock (C25.16); on one group's page, the page's. */
export function DayClock({
  groupId,
  competitionId,
  children,
}: {
  groupId: GroupId | undefined
  competitionId?: CompetitionId | undefined
  children: ReactNode
}) {
  const clocks = use(Clocks)
  const group =
    groupId ?? (competitionId === undefined ? undefined : clocks?.groupOfCompetition(competitionId))
  if (clocks === undefined || group === undefined) return children
  return <ClockProvider timeZone={clocks.zoneOf(group)}>{children}</ClockProvider>
}
