import {
  calendarDay,
  groupTimeZone,
  type GroupId,
  type LedgerView,
  type QueryInput,
} from '@repo/domain'
import { useGroup, useGroupMoney, useNow } from '@/lib/data'

/*
 * Every screen that asks for a group's money asks the same question, so the
 * home, the caixa, the about page and the nav card share one answer: built
 * only here. Kept apart from the caixa's modules, so the shell that reads it
 * loads none of them.
 */

/**
 * The clock the caixa's days are read in: its group's, on whatever page it
 * shows (a championship's page is on the championship's clock, its caixa is
 * not).
 */
export function useMoneyZone(groupId: GroupId): string {
  return groupTimeZone(useGroup(groupId))
}

/** The whole caixa, with the reader's month for its spending and its monthly fee. */
export function useWholeMoneyInput(groupId: GroupId): QueryInput<'groupMoneyOnPage'> {
  const zone = useMoneyZone(groupId)
  const month = calendarDay(Date.parse(useNow()), zone).slice(0, 7)
  return { groupId, view: {}, zone, month }
}

/** One view of the caixa: no month, its totals are the whole caixa's. */
export function viewMoneyInput(
  groupId: GroupId,
  view: LedgerView,
  zone: string,
): QueryInput<'groupMoneyOnPage'> {
  return { groupId, view, zone }
}

/** The whole caixa as the reader may see it (`groupMoney`); `undefined` until it comes or if it cannot. */
export function useWholeMoney(groupId: GroupId) {
  return useGroupMoney(useWholeMoneyInput(groupId))
}
