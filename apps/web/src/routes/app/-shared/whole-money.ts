import { calendarDay, type GroupId, type LedgerView, type QueryInput } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useGroupMoney, useNow } from '@/lib/data'

/*
 * Every screen that asks for a group's money asks the same question, so the
 * home, the caixa, the about page and the nav card share one answer: built
 * only here. Kept apart from the caixa's modules, so the shell that reads it
 * loads none of them.
 */

/** The page's clock, which the caixa's days are read in: the group's zone on its pages (`PageClock`). */
export function useMoneyZone(): string {
  return useIntl().timeZone ?? 'America/Sao_Paulo'
}

/** The whole caixa, with the reader's month for its spending and its monthly fee. */
export function useWholeMoneyInput(groupId: GroupId): QueryInput<'groupMoney'> {
  const zone = useMoneyZone()
  const month = calendarDay(Date.parse(useNow()), zone).slice(0, 7)
  return { groupId, view: {}, zone, month }
}

/** One view of the caixa: no month, its totals are the whole caixa's. */
export function viewMoneyInput(
  groupId: GroupId,
  view: LedgerView,
  zone: string,
): QueryInput<'groupMoney'> {
  return { groupId, view, zone }
}

/** The whole caixa as the reader may see it (`groupMoney`); `undefined` until it comes or if it cannot. */
export function useWholeMoney(groupId: GroupId) {
  return useGroupMoney(useWholeMoneyInput(groupId))
}
