import { type GroupId } from '@repo/domain'
import { createContext, use, type ReactNode } from 'react'
import { ClockProvider } from '@/lib/intl'

/**
 * On a list of days across groups (a career): which clock each group's
 * peladas are on. Absent: one group's page, whose own clock is the page's
 * (`PageClock`).
 */
export type DayClocks = {
  zoneOf: (groupId: GroupId) => string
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

/**
 * One day on its own clock (C25.16): a championship's on the championship's
 * (`timeZone`, which the day carries, on every page); a pelada's on its
 * group's across groups, and on one group's page the page's.
 */
export function DayClock({
  groupId,
  timeZone,
  children,
}: {
  groupId: GroupId | undefined
  /** A championship's day: its own clock. */
  timeZone?: string | undefined
  children: ReactNode
}) {
  const clocks = use(Clocks)
  const zone = timeZone ?? (groupId === undefined ? undefined : clocks?.zoneOf(groupId))
  if (zone === undefined) return children
  return <ClockProvider timeZone={zone}>{children}</ClockProvider>
}
