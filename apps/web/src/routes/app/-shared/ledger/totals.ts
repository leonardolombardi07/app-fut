import { type ChargeEntry, type LedgerEntryId, type MoneyEntry, type PlayerId } from '@repo/domain'

/** The headline numbers of one view of the caixa. */
export type ViewTotals = {
  spent: number
  charges: ChargeEntry[]
  charged: number
  feesPaid: number
  /** What players still owe in this view. */
  pending: number
  /** What the players themselves carry, so "per head" never counts what the pot absorbed. */
  shared: number
  /** How many people carry a share of what was spent. */
  sharers: number
}

/**
 * The numbers above a narrowed caixa, wherever it is shown: the pelada's caixa
 * and the card on its overview read these, so they never disagree. `seen` is
 * what the viewer may see, so a total never tells more than the list does.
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
