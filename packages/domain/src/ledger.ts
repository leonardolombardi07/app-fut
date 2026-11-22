import { z } from 'zod'
import { GroupId, Instant, LedgerEntryId, PlayerId, SessionId } from './ids'
import { Centavos, centavos } from './money'

const entryBase = {
  id: LedgerEntryId,
  groupId: GroupId,
  playerId: PlayerId,
  at: Instant,
  recordedBy: PlayerId,
}

export const ChargeReason = z.enum(['monthly', 'dropIn', 'courtSplit', 'other'])
export type ChargeReason = z.infer<typeof ChargeReason>

/**
 * The ledger is append-only and track-only: we never hold money. A wrong entry
 * is corrected by a `reversal`, never edited. Balances are projections.
 */
export const LedgerEntry = z.discriminatedUnion('kind', [
  z.object({
    ...entryBase,
    kind: z.literal('charge'),
    amount: Centavos,
    reason: ChargeReason,
    sessionId: SessionId.optional(),
    /** The month a monthly fee is for, as "YYYY-MM". Makes charging a month repeatable safely. */
    period: z
      .string()
      .regex(/^\d{4}-\d{2}$/)
      .optional(),
  }),
  z.object({
    ...entryBase,
    kind: z.literal('payment'),
    amount: Centavos,
    method: z.enum(['pix', 'cash']),
  }),
  z.object({ ...entryBase, kind: z.literal('reversal'), reversesId: LedgerEntryId }),
])
export type LedgerEntry = z.infer<typeof LedgerEntry>
export type ChargeEntry = Extract<LedgerEntry, { kind: 'charge' }>
export type PaymentEntry = Extract<LedgerEntry, { kind: 'payment' }>

/** Charges and payments that have not been reversed, oldest first. */
export function effectiveEntries(entries: readonly LedgerEntry[]): (ChargeEntry | PaymentEntry)[] {
  const reversed = new Set(
    entries.flatMap((entry) => (entry.kind === 'reversal' ? [entry.reversesId] : [])),
  )
  return entries
    .filter(
      (entry): entry is ChargeEntry | PaymentEntry =>
        entry.kind !== 'reversal' && !reversed.has(entry.id),
    )
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
}

/** What each player owes (positive) or has in credit (negative). */
export function balances(entries: readonly LedgerEntry[]): Map<PlayerId, Centavos> {
  const totals = new Map<PlayerId, number>()
  for (const entry of effectiveEntries(entries)) {
    const sign = entry.kind === 'charge' ? 1 : -1
    totals.set(entry.playerId, (totals.get(entry.playerId) ?? 0) + sign * entry.amount)
  }
  return new Map([...totals].map(([playerId, total]) => [playerId, centavos(total)]))
}

export type LedgerSummary = {
  /** Sum of everything still owed. */
  outstanding: Centavos
  /** Sum of all payments received. */
  received: Centavos
  debtors: number
}

export function summarize(entries: readonly LedgerEntry[]): LedgerSummary {
  const effective = effectiveEntries(entries)
  const owed = [...balances(entries).values()].filter((balance) => balance > 0)
  return {
    outstanding: centavos(owed.reduce((sum, balance) => sum + balance, 0)),
    received: centavos(
      effective.reduce((sum, entry) => (entry.kind === 'payment' ? sum + entry.amount : sum), 0),
    ),
    debtors: owed.length,
  }
}
