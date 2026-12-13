import { z } from 'zod'
import { ExpenseCategory } from './expense-category'
import { CompetitionId, LocalDate, PlayerId, PoolId, SessionId } from './ids'
import { isKnownTimeZone } from './zoned-time'
import {
  effectiveEntries,
  involves,
  type ChargeEntry,
  type LedgerAccess,
  type LedgerEntry,
  type MoneyEntry,
} from './ledger'

/*
 * One cut of the caixa, shared by the caixa's screens, its named query
 * (`groupMoney` with a `view`) and the history pages: which entries count in
 * a pelada, a championship or a rateio, a period, a person or a category.
 */

/** Where a view looks: absent is the whole caixa. */
export const LedgerScope = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), id: SessionId }),
  z.object({ kind: z.literal('competition'), id: CompetitionId }),
  z.object({ kind: z.literal('pool'), id: PoolId }),
])
export type LedgerScope = z.infer<typeof LedgerScope>

export const LedgerView = z.object({
  scope: LedgerScope.optional(),
  /** Calendar days, inclusive, in the zone the days are read in. */
  from: LocalDate.optional(),
  to: LocalDate.optional(),
  person: PlayerId.optional(),
  category: ExpenseCategory.optional(),
})
export type LedgerView = z.infer<typeof LedgerView>

/** What the cut reads of a view: the query's parsed view, or a screen's filters with plain days. */
export type LedgerCut = {
  scope?: LedgerScope | undefined
  from?: string | undefined
  to?: string | undefined
  person?: PlayerId | undefined
  category?: ExpenseCategory | undefined
}

/** An IANA time zone the days of a query are read in, refused when unknown rather than failing later. */
export const QueryZone = z.string().min(3).max(60).refine(isKnownTimeZone, 'Not a known time zone')

/** The calendar day an instant falls on, in the zone the view is read in. */
export type DayOf = (instant: string) => string

/** The calendar day an entry counts on: an expense's or the opening's own date, else when it was recorded. */
export function dayOfEntry(entry: MoneyEntry, dayOf: DayOf): string {
  return entry.kind === 'expense' || entry.kind === 'opening' ? entry.date : dayOf(entry.at)
}

/** The fee a payment marks as paid, if any. */
type ChargeOf = (entry: MoneyEntry) => ChargeEntry | undefined

function inScope(entry: MoneyEntry, scope: LedgerScope | undefined, chargeOf: ChargeOf): boolean {
  if (scope === undefined) return true
  /* The opening is the whole caixa's: no pelada, championship or rateio holds it. */
  if (entry.kind === 'opening') return false
  switch (scope.kind) {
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

function chargeLookup(effective: readonly MoneyEntry[]): ChargeOf {
  const charges = new Map<string, ChargeEntry>()
  for (const entry of effective) if (entry.kind === 'charge') charges.set(entry.id, entry)
  return (entry) =>
    entry.kind === 'payment' && entry.settles !== undefined ? charges.get(entry.settles) : undefined
}

/**
 * The entries that still count and fall in the view. Reversed and replaced
 * entries are taken out before the cut, so a reversal outside the view still
 * cancels what it reverses.
 */
export function ledgerEntriesIn(
  ledger: readonly LedgerEntry[],
  view: LedgerCut,
  dayOf: DayOf,
): MoneyEntry[] {
  const effective = effectiveEntries(ledger)
  const chargeOf = chargeLookup(effective)
  return effective.filter((entry) => {
    if (!inScope(entry, view.scope, chargeOf)) return false
    const day = dayOfEntry(entry, dayOf)
    if (view.from !== undefined && day < view.from) return false
    if (view.to !== undefined && day > view.to) return false
    if (view.person !== undefined && !involves(entry, view.person)) return false
    if (view.category !== undefined) {
      return entry.kind === 'expense' && entry.category === view.category
    }
    return true
  })
}

/**
 * What of the caixa one person may see: everything, or their own entries and,
 * with `spending`, what the pot paid for. A total is counted over this, so it
 * never tells more than the list does.
 */
export function ledgerSeenBy(
  viewer: PlayerId,
  access: LedgerAccess,
): (entry: LedgerEntry) => boolean {
  const all = access.sees === 'everything'
  return function seen(entry) {
    if (all || involves(entry, viewer)) return true
    /* Who sees where the pot's money went sees what it began with: its cash counts both. */
    if (access.sees === 'spending' && entry.kind === 'opening') return true
    return access.sees === 'spending' && entry.kind === 'expense' && involves(entry, 'pot')
  }
}

/**
 * The caixa's rows a person is sent, on every path (C27.4): what any Player
 * they stand behind sees (`ledgerSeenBy`), and a reversal with what it
 * reverses, since alone it involves nobody. `rows` holds what the reversals
 * among them reverse; a reversal whose entry is not there is not sent.
 */
export function ledgerRowsSeen<Entry extends LedgerEntry>(
  selves: Iterable<string>,
  access: LedgerAccess,
  rows: readonly Entry[],
): Entry[] {
  if (access.manage || access.sees === 'everything') return [...rows]
  if (access.sees === 'none') return []
  const rules = [...selves].map((self) => ledgerSeenBy(PlayerId.parse(self), access))
  const seen = new Set<string>()
  for (const entry of rows) {
    if (entry.kind === 'reversal') continue
    if (rules.some((rule) => rule(entry))) seen.add(entry.id)
  }
  return rows.filter((entry) =>
    entry.kind === 'reversal' ? seen.has(entry.reversesId) : seen.has(entry.id),
  )
}

/** The receipts these entries and payment claims name. */
export function receiptsNamedBy(namers: Iterable<{ attachments: readonly string[] }>): Set<string> {
  const named = new Set<string>()
  for (const namer of namers) for (const id of namer.attachments) named.add(id)
  return named
}

/**
 * The receipts a person is sent (C27.5): those they uploaded, and those an
 * entry or a payment claim they are sent names. A receipt shows what was paid
 * and by whom, so it goes no further than what it is attached to; a reversed
 * entry keeps its receipt, as it keeps its place in the history.
 */
export function receiptsSeen<File extends { id: string; uploadedBy: string }>(
  selves: ReadonlySet<string>,
  named: ReadonlySet<string>,
  files: readonly File[],
): File[] {
  return files.filter((file) => selves.has(file.uploadedBy) || named.has(file.id))
}
