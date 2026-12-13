import { type ExpenseCategory } from './expense-category'
import { type LedgerEntryId, type PlayerId } from './ids'
import {
  chargedPeriods,
  effectiveEntries,
  postings,
  type BillingPeriod,
  type ChargeEntry,
  type LedgerEntry,
  type MoneyEntry,
} from './ledger'
import { dayOfEntry, type DayOf } from './ledger-view'

/*
 * The caixa's own totals beyond one view (`groupMoney`): what each place
 * spent and still misses, a month's spending, the monthly fee. Pure: the
 * server answers them, and the caixa shows them as they come.
 */

/** A place money is recorded against: the caixa's views besides the whole and a period. */
export type MoneyPlaceKind = 'session' | 'competition' | 'pool'

export type MoneyPlace = {
  kind: MoneyPlaceKind
  id: string
  /** What was spent there, of what the reader may see. */
  spent: number
  /**
   * What players still miss there, as that place's view counts it: present
   * with 0 once all is paid, absent when nobody ever owed anything there.
   * Only to who sees everyone's money, since it tells who has not paid.
   */
  pending?: number
}

/** The places an entry is in, as the views put it there (`ledgerEntriesIn`): a fee's payment in the fee's. */
function placesOf(
  entry: MoneyEntry,
  charges: ReadonlyMap<string, ChargeEntry>,
): { kind: MoneyPlaceKind; id: string }[] {
  if (entry.kind === 'opening') return []
  const fee =
    entry.kind === 'payment' && entry.settles !== undefined ? charges.get(entry.settles) : undefined
  const own = fee ?? entry
  return [
    ...(own.sessionId === undefined ? [] : [{ kind: 'session' as const, id: own.sessionId }]),
    ...(own.competitionId === undefined
      ? []
      : [{ kind: 'competition' as const, id: own.competitionId }]),
    ...(entry.kind === 'charge' || entry.poolId === undefined
      ? []
      : [{ kind: 'pool' as const, id: entry.poolId }]),
  ]
}

const kindOrder: Record<MoneyPlaceKind, number> = { session: 0, competition: 1, pool: 2 }

/**
 * Every place with spending or with money owed, in a fixed order. `seen` is
 * what the reader may see of the caixa (`ledgerSeenBy`): spending counts only
 * that. `pending` is worked out over everything, and only when `withPending`.
 */
export function moneyPlaces(
  ledger: readonly LedgerEntry[],
  seen: (entry: LedgerEntry) => boolean,
  withPending: boolean,
): MoneyPlace[] {
  const entries = effectiveEntries(ledger)
  const charges = new Map<string, ChargeEntry>()
  for (const entry of entries) if (entry.kind === 'charge') charges.set(entry.id, entry)
  const spent = new Map<string, number>()
  const owing = new Map<string, Map<string, number>>()
  const kinds = new Map<string, { kind: MoneyPlaceKind; id: string }>()
  for (const entry of entries) {
    for (const place of placesOf(entry, charges)) {
      const key = `${place.kind}:${place.id}`
      if (entry.kind === 'expense' && seen(entry)) {
        spent.set(key, (spent.get(key) ?? 0) + entry.amount)
        kinds.set(key, place)
      }
      if (!withPending) continue
      const people = owing.get(key) ?? new Map<string, number>()
      for (const posting of postings(entry)) {
        if (posting.party !== 'pot') {
          people.set(posting.party, (people.get(posting.party) ?? 0) + posting.amount)
        }
      }
      owing.set(key, people)
      kinds.set(key, place)
    }
  }
  const places: MoneyPlace[] = []
  for (const [key, place] of kinds) {
    const people = owing.get(key)
    let pending: number | undefined
    if (people !== undefined && people.size > 0) {
      pending = 0
      for (const amount of people.values()) if (amount > 0) pending += amount
    }
    const total = spent.get(key) ?? 0
    if (total === 0 && pending === undefined) continue
    places.push({ ...place, spent: total, ...(pending === undefined ? {} : { pending }) })
  }
  return places.sort(
    (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

export type MonthSpending = {
  /** What the caixa itself paid that month. */
  total: number
  /** Every expense of the month by category, largest first. */
  byCategory: { category: ExpenseCategory; amount: number }[]
}

/** A month's spending (`YYYY-MM`), each expense on its own day, of what the reader may see. */
export function monthSpending(
  ledger: readonly LedgerEntry[],
  seen: (entry: LedgerEntry) => boolean,
  month: BillingPeriod,
  dayOf: DayOf,
): MonthSpending {
  let total = 0
  const totals = new Map<ExpenseCategory, number>()
  for (const entry of effectiveEntries(ledger)) {
    if (entry.kind !== 'expense' || !seen(entry)) continue
    if (!dayOfEntry(entry, dayOf).startsWith(`${month}-`)) continue
    if (entry.paidBy === 'pot') total += entry.amount
    totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount)
  }
  return {
    total,
    byCategory: [...totals]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount || (a.category < b.category ? -1 : 1)),
  }
}

/** The month after a `YYYY-MM`. */
export function nextPeriod(period: BillingPeriod): BillingPeriod {
  const [year = 0, month = 1] = period.split('-').map(Number)
  return month === 12
    ? `${String(year + 1)}-01`
    : `${String(year)}-${String(month + 1).padStart(2, '0')}`
}

export type MonthlyState = { period: BillingPeriod; state: 'due' | 'done' }

/** The monthly fee of a month and the next: charged (`done`) or still to charge (`due`). */
export function monthlyStates(
  ledger: readonly LedgerEntry[],
  month: BillingPeriod,
): MonthlyState[] {
  const charged = chargedPeriods(ledger)
  return [month, nextPeriod(month)].map((period) => ({
    period,
    state: charged.has(period) ? 'done' : 'due',
  }))
}

export type ViewTotals = {
  spent: number
  charges: ChargeEntry[]
  charged: number
  feesPaid: number
  pending: number
  /** What the players themselves carry, so "per head" never counts what the pot absorbed. */
  shared: number
  /** How many people carry a share of what was spent. */
  sharers: number
}

/**
 * The numbers above a narrowed caixa: a pelada's, championship's or person's
 * caixa, the card on a championship's overview and `groupMoney`'s view read
 * these, so they never disagree. `seen` is what the reader may see, so a
 * total never tells more than the list does; `balances` gives what is still
 * missing; `paid` the fees marked paid anywhere in the caixa.
 */
export function viewTotals(
  seen: readonly MoneyEntry[],
  balances: ReadonlyMap<PlayerId, number>,
  paid: ReadonlyMap<LedgerEntryId, unknown>,
): ViewTotals {
  let spent = 0
  let shared = 0
  const sharers = new Set<PlayerId>()
  const charges: ChargeEntry[] = []
  for (const entry of seen) {
    if (entry.kind === 'charge') charges.push(entry)
    if (entry.kind !== 'expense') continue
    spent += entry.amount
    for (const share of entry.shares) {
      if (share.party === 'pot') continue
      shared += share.amount
      sharers.add(share.party)
    }
  }
  let pending = 0
  for (const amount of balances.values()) if (amount > 0) pending += amount
  return {
    spent,
    charges,
    charged: charges.reduce((sum, entry) => sum + entry.amount, 0),
    feesPaid: charges.filter((entry) => paid.has(entry.id)).length,
    pending,
    shared,
    sharers: sharers.size,
  }
}
