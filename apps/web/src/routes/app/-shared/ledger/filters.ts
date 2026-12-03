import {
  CompetitionId,
  ExpenseCategory,
  LocalDate,
  PlayerId,
  PoolId,
  SessionId,
  effectiveEntries,
  involves,
  type LedgerEntry,
  type MoneyEntry,
} from '@repo/domain'
import { z } from 'zod'
import { type DayOf } from './model'

/**
 * The caixa's view in the address, so a link shares it and going back restores
 * it: the summary, everything, one pelada or one championship; then a period,
 * a person, a category. A stale or edited link drops what it cannot read.
 */
export const LedgerSearch = z.object({
  /** The whole activity list. Without it, a pelada or a championship, the summary. */
  ver: z.literal('tudo').optional().catch(undefined),
  pelada: SessionId.optional().catch(undefined),
  campeonato: CompetitionId.optional().catch(undefined),
  rateio: PoolId.optional().catch(undefined),
  de: LocalDate.optional().catch(undefined),
  ate: LocalDate.optional().catch(undefined),
  pessoa: PlayerId.optional().catch(undefined),
  categoria: ExpenseCategory.optional().catch(undefined),
  /**
   * Something to start on arrival, from a link elsewhere (the rail's Caixa
   * card): `despesa` opens a new expense. Read once, then dropped from the
   * address, so going back or reloading does not open it again.
   */
  acao: z.literal('despesa').optional().catch(undefined),
})
export type LedgerSearch = z.infer<typeof LedgerSearch>

/** What the caixa shows: its summary, everything, one pelada, one championship, or one rateio. */
export type Scope =
  | { kind: 'home' }
  | { kind: 'all' }
  | { kind: 'session'; id: SessionId }
  | { kind: 'competition'; id: CompetitionId }
  | { kind: 'pool'; id: PoolId }

export type Filters = {
  scope: Scope
  /** Calendar days, inclusive. */
  from: string | undefined
  to: string | undefined
  person: PlayerId | undefined
  category: ExpenseCategory | undefined
}

export function filtersOf(search: LedgerSearch): Filters {
  const refined =
    search.de !== undefined ||
    search.ate !== undefined ||
    search.pessoa !== undefined ||
    search.categoria !== undefined
  const scope: Scope =
    search.pelada !== undefined
      ? { kind: 'session', id: search.pelada }
      : search.campeonato !== undefined
        ? { kind: 'competition', id: search.campeonato }
        : search.rateio !== undefined
          ? { kind: 'pool', id: search.rateio }
          : search.ver === 'tudo' || refined
            ? { kind: 'all' }
            : { kind: 'home' }
  return {
    scope,
    from: search.de,
    to: search.ate,
    person: search.pessoa,
    category: search.categoria,
  }
}

/** The address for a set of filters: what is not set is left out. */
export function searchOf(filters: Filters): LedgerSearch {
  return {
    ...(filters.scope.kind === 'all' ? { ver: 'tudo' as const } : {}),
    ...(filters.scope.kind === 'session' ? { pelada: filters.scope.id } : {}),
    ...(filters.scope.kind === 'competition' ? { campeonato: filters.scope.id } : {}),
    ...(filters.scope.kind === 'pool' ? { rateio: filters.scope.id } : {}),
    ...(filters.from === undefined ? {} : { de: LocalDate.parse(filters.from) }),
    ...(filters.to === undefined ? {} : { ate: LocalDate.parse(filters.to) }),
    ...(filters.person === undefined ? {} : { pessoa: filters.person }),
    ...(filters.category === undefined ? {} : { categoria: filters.category }),
  }
}

/** The summary: nothing chosen. */
export const noFilters: Filters = {
  scope: { kind: 'home' },
  from: undefined,
  to: undefined,
  person: undefined,
  category: undefined,
}

/** Narrowed beyond the scope: a period, a person or a category. */
export function isRefined(filters: Filters): boolean {
  return (
    filters.from !== undefined ||
    filters.to !== undefined ||
    filters.person !== undefined ||
    filters.category !== undefined
  )
}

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
     * A payment counts in the pelada or championship it was recorded for, and
     * one that settles a fee counts where the fee does.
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
