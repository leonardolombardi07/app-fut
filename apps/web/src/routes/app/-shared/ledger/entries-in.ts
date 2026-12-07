import { effectiveEntries, involves, type LedgerEntry, type MoneyEntry } from '@repo/domain'
import { type Filters, type Scope } from './filters'
import { type DayOf } from './model'

/** The calendar day an entry counts on: an expense's own date, else when it was recorded. */
function dayOfEntry(entry: MoneyEntry, dayOf: DayOf): string {
  return entry.kind === 'expense' ? entry.date : dayOf(entry.at)
}

/** The fee a payment marks as paid, if any. */
type ChargeOf = (entry: MoneyEntry) => MoneyEntry | undefined

function inScope(entry: MoneyEntry, scope: Scope, chargeOf: ChargeOf): boolean {
  switch (scope.kind) {
    case 'home':
    case 'all':
      return true
    /*
     * An entry counts in the pelada or championship it was recorded for; a
     * payment that settles a fee counts where the fee does.
     */
    case 'session':
      return (chargeOf(entry) ?? entry).sessionId === scope.id
    case 'competition':
      return (chargeOf(entry) ?? entry).competitionId === scope.id
    /* A rateio keeps its own payments: settling up there is part of it. */
    case 'pool':
      return entry.kind !== 'charge' && entry.poolId === scope.id
  }
}

/** Looks up the fee a payment settles among the entries that still count. */
function chargeLookup(effective: readonly MoneyEntry[]): ChargeOf {
  const charges = new Map<string, MoneyEntry>()
  for (const entry of effective) if (entry.kind === 'charge') charges.set(entry.id, entry)
  return (entry) =>
    entry.kind === 'payment' && entry.settles !== undefined ? charges.get(entry.settles) : undefined
}

/**
 * The entries that still count and match the filters. Reversed and replaced
 * entries are taken out before filtering, so a reversal outside the view
 * still cancels what it reverses.
 */
export function entriesIn(
  ledger: readonly LedgerEntry[],
  filters: Filters,
  dayOf: DayOf,
): MoneyEntry[] {
  const effective = effectiveEntries(ledger)
  const chargeOf = chargeLookup(effective)
  return effective.filter((entry) => {
    if (!inScope(entry, filters.scope, chargeOf)) return false
    const day = dayOfEntry(entry, dayOf)
    if (filters.from !== undefined && day < filters.from) return false
    if (filters.to !== undefined && day > filters.to) return false
    if (filters.person !== undefined && !involves(entry, filters.person)) return false
    if (filters.category !== undefined) {
      return entry.kind === 'expense' && entry.category === filters.category
    }
    return true
  })
}
