import {
  ledgerSeenBy,
  mayAmend,
  type ChargeEntry,
  type ChargeReason,
  type ExpenseCategory,
  type ExpenseEntry,
  type LedgerAccess,
  type LedgerEntry,
  type MoneyEntry,
  type OpeningEntry,
  type Party,
  type PaymentEntry,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  CalendarClock,
  FileText,
  Flag,
  Hand,
  LandPlot,
  Receipt,
  ShoppingBag,
  Ticket,
  UtensilsCrossed,
  ArrowRightLeft,
  PiggyBank,
  type LucideIcon,
} from 'lucide-react'

export const categoryLabel: Record<ExpenseCategory, MessageKey> = {
  court: 'ledger.category.court',
  goalkeeper: 'ledger.category.goalkeeper',
  referee: 'ledger.category.referee',
  equipment: 'ledger.category.equipment',
  food: 'ledger.category.food',
  other: 'ledger.category.other',
}

export const categoryIcon: Record<ExpenseCategory, LucideIcon> = {
  court: LandPlot,
  goalkeeper: Hand,
  referee: Flag,
  equipment: ShoppingBag,
  food: UtensilsCrossed,
  other: Receipt,
}

export const chargeIcon: Record<ChargeReason, LucideIcon> = {
  monthly: CalendarClock,
  dropIn: Ticket,
  other: FileText,
}

export const paymentIcon = ArrowRightLeft

/** What the pot held before the caixa began here. */
export const openingIcon = PiggyBank

/** Fees charged together: a month's, or a session's drop-ins. */
export type ChargeBatch = {
  kind: 'charges'
  key: string
  reason: ChargeReason
  period: string | undefined
  sessionId: SessionId | undefined
  entries: ChargeEntry[]
  total: number
  /** "YYYY-MM-DD" in the app's time zone, for ordering and month headers. */
  day: string
}

/** Payments into the pot on one day. */
export type PaymentBatch = {
  kind: 'payments'
  key: string
  entries: PaymentEntry[]
  total: number
  day: string
}

export type FeedItem =
  | { kind: 'expense'; key: string; entry: ExpenseEntry; day: string }
  | { kind: 'payment'; key: string; entry: PaymentEntry; day: string }
  | { kind: 'opening'; key: string; entry: OpeningEntry; day: string }
  | ChargeBatch
  | PaymentBatch

/**
 * A fee still to pay, as the lists show it and marking it paid needs it: a
 * charge from the ledger, or one the caixa's answer names (`unpaidCharges`).
 */
export type Fee = Pick<
  ChargeEntry,
  'id' | 'groupId' | 'playerId' | 'amount' | 'reason' | 'period' | 'sessionId' | 'competitionId'
>

/** The day an instant falls on, in the app's time zone. */
export type DayOf = (instant: string) => string

function batchKey(entry: ChargeEntry): string {
  if (entry.reason === 'monthly' && entry.period !== undefined) return `monthly:${entry.period}`
  if (entry.sessionId !== undefined) return `${entry.reason}:${entry.sessionId}`
  return `single:${entry.id}`
}

/** What one person may see of the caixa: the domain's rule (`ledgerSeenBy`). */
export function visibleTo(viewer: PlayerId, access: LedgerAccess): (entry: LedgerEntry) => boolean {
  return ledgerSeenBy(viewer, access)
}

/**
 * The feed one person may see (`visibleTo`) of entries already filtered, newest
 * first. A day's payments into the pot are one line.
 */
export function feedOf(
  entries: readonly MoneyEntry[],
  viewer: PlayerId,
  access: LedgerAccess,
  dayOf: DayOf,
): FeedItem[] {
  const visible = visibleTo(viewer, access)

  const items: FeedItem[] = []
  const batches = new Map<string, ChargeBatch>()
  const intoPot = new Map<string, PaymentEntry[]>()
  for (const entry of entries) {
    if (!visible(entry)) continue
    switch (entry.kind) {
      case 'expense':
        items.push({ kind: 'expense', key: entry.id, entry, day: entry.date })
        break
      case 'opening':
        items.push({ kind: 'opening', key: entry.id, entry, day: entry.date })
        break
      case 'payment': {
        const day = dayOf(entry.at)
        if (entry.to === 'pot') intoPot.set(day, [...(intoPot.get(day) ?? []), entry])
        else items.push({ kind: 'payment', key: entry.id, entry, day })
        break
      }
      case 'charge': {
        const key = batchKey(entry)
        const batch = batches.get(key)
        if (batch) {
          batch.entries.push(entry)
          batch.total += entry.amount
        } else {
          const created: ChargeBatch = {
            kind: 'charges',
            key,
            reason: entry.reason,
            period: entry.period,
            sessionId: entry.sessionId,
            entries: [entry],
            total: entry.amount,
            day: dayOf(entry.at),
          }
          batches.set(key, created)
          items.push(created)
        }
        break
      }
    }
  }
  for (const [day, entries] of intoPot) {
    const [only] = entries
    if (entries.length === 1 && only) {
      items.push({ kind: 'payment', key: only.id, entry: only, day })
    } else {
      const total = entries.reduce((sum, entry) => sum + entry.amount, 0)
      items.push({ kind: 'payments', key: `paid:${day}`, entries, total, day })
    }
  }
  return items.sort((a, b) => b.day.localeCompare(a.day) || b.key.localeCompare(a.key))
}

/** Items by month, newest month first: "2026-11" and its items. */
export function byMonth(items: readonly FeedItem[]): [string, FeedItem[]][] {
  const months = new Map<string, FeedItem[]>()
  for (const item of items) {
    const month = item.day.slice(0, 7)
    const list = months.get(month)
    if (list === undefined) months.set(month, [item])
    else list.push(item)
  }
  return [...months]
}

function paymentEffect(entry: PaymentEntry, party: Party): number {
  return (entry.to === party ? entry.amount : 0) - (entry.from === party ? entry.amount : 0)
}

/** What an item does to one party, netted: positive costs them. */
export function itemEffect(item: FeedItem, party: Party): number {
  switch (item.kind) {
    case 'charges':
      return item.entries.reduce((sum, entry) => {
        if (party === 'pot') return sum - entry.amount
        return sum + (entry.playerId === party ? entry.amount : 0)
      }, 0)
    case 'payment':
      return paymentEffect(item.entry, party)
    case 'payments':
      return item.entries.reduce((sum, entry) => sum + paymentEffect(entry, party), 0)
    /* The pot's own cash: nobody's part. */
    case 'opening':
      return 0
    case 'expense': {
      const { entry } = item
      const share = entry.shares.reduce(
        (sum, each) => sum + (each.party === party ? each.amount : 0),
        0,
      )
      return share - (entry.paidBy === party ? entry.amount : 0)
    }
  }
}

/** Centavos as the user types them back: "30,00". */
export function moneyText(amount: number): string {
  const whole = Math.floor(amount / 100)
  const cents = String(amount % 100).padStart(2, '0')
  return `${String(whole)},${cents}`
}

/** An entry that is corrected by recording a new version of it. */
export type EditableEntry = ExpenseEntry | PaymentEntry | OpeningEntry

/**
 * A payment that marks a fee paid is not edited: the fee's toggle unmarks it,
 * and the fee itself carries the amount.
 */
export function editableOf(
  item: FeedItem,
  access: LedgerAccess,
  viewer: PlayerId,
): EditableEntry | undefined {
  if (item.kind !== 'expense' && item.kind !== 'payment' && item.kind !== 'opening') {
    return undefined
  }
  if (!mayAmend(access, viewer, item.entry)) return undefined
  if (item.kind === 'payment' && item.entry.settles !== undefined) return undefined
  return item.entry
}
