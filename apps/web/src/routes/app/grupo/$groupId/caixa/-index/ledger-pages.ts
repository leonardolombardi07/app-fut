import { type GroupId, type HistoryFilter, type MoneyEntry } from '@repo/domain'
import { useMemo } from 'react'
import { useHistoryPages } from '@/lib/data'
import { entriesIn } from '../../../../-shared/ledger/entries-in'
import { type Filters } from '../../../../-shared/ledger/filters'
import { type DayOf } from '../../../../-shared/ledger/model'

/** The caixa's filters as a ledger history page takes them, cut by days in `zone`. */
function historyFilterOf(filters: Filters, zone: string): HistoryFilter {
  const { scope } = filters
  return {
    ...(scope.kind === 'session' ? { session: scope.id } : {}),
    ...(scope.kind === 'competition' ? { competition: scope.id } : {}),
    ...(scope.kind === 'pool' ? { pool: scope.id } : {}),
    ...(filters.person === undefined ? {} : { player: filters.person }),
    ...(filters.category === undefined ? {} : { category: filters.category }),
    ...(filters.from === undefined ? {} : { from: filters.from }),
    ...(filters.to === undefined ? {} : { to: filters.to }),
    ...(filters.from === undefined && filters.to === undefined ? {} : { zone }),
  }
}

/**
 * The entries of one view of the caixa, newest pages first, as many pages as
 * were asked for. Cut again here with the caixa's own rule: the pages bring a
 * reversal with what it takes back, and the newest version of an edit, both
 * newer than what they cancel, so what a page holds is never an entry that no
 * longer counts.
 */
export function useLedgerPages(groupId: GroupId, filters: Filters, zone: string, dayOf: DayOf) {
  const filter = useMemo(() => historyFilterOf(filters, zone), [filters, zone])
  const pages = useHistoryPages('ledger', groupId, filter)
  const entries: MoneyEntry[] = useMemo(
    () => entriesIn(pages.rows, filters, dayOf),
    [pages.rows, filters, dayOf],
  )
  return {
    entries,
    hasMore: pages.hasMore,
    loading: pages.loading,
    failed: pages.failed,
    more: pages.more,
  }
}
