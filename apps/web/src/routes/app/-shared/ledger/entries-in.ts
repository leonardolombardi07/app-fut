import { ledgerEntriesIn, type LedgerEntry, type MoneyEntry } from '@repo/domain'
import { type Filters } from './filters'
import { type DayOf } from './model'

/**
 * The entries that still count and match the filters: the caixa's one cut
 * (`ledgerEntriesIn`), shared with `groupMoney`'s view and the history pages.
 * The summary and the whole list have no scope.
 */
export function entriesIn(
  ledger: readonly LedgerEntry[],
  filters: Filters,
  dayOf: DayOf,
): MoneyEntry[] {
  const { scope } = filters
  return ledgerEntriesIn(
    ledger,
    { ...filters, scope: scope.kind === 'home' || scope.kind === 'all' ? undefined : scope },
    dayOf,
  )
}
