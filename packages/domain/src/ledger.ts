import { z } from 'zod'
import { ExpenseCategory } from './expense-category'
import { AttachmentList } from './attachment'
import {
  CompetitionId,
  GroupId,
  Instant,
  LedgerEntryId,
  LocalDate,
  PlayerId,
  PoolId,
  SessionId,
} from './ids'
import { Centavos, centavos, splitEvenly } from './money'
import { type Standing } from './permissions'

/*
 * The caixa. Track-only: we never hold money, we record who paid what for whom.
 *
 * Money moves between parties: the players and the group's own pot. Every
 * entry is a set of postings that add up to zero, so what one party owes
 * another always balances. Entries are append-only: a wrong one is reversed or
 * replaced by a newer one, never edited. Positions, the pot's cash and who
 * should pay whom are projections.
 */

/**
 * Who money moves between: a player, or the group's pot (the caixa the
 * organizer keeps). Player ids are UUIDs, so they never read "pot".
 */
export const Party = z.union([z.literal('pot'), PlayerId])
export type Party = z.infer<typeof Party>

/** The month a fee or an expense is for, as "YYYY-MM". */
export const BillingPeriod = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
export type BillingPeriod = z.infer<typeof BillingPeriod>

export const ChargeReason = z.enum(['monthly', 'dropIn', 'other'])
export type ChargeReason = z.infer<typeof ChargeReason>

export { ExpenseCategory }

export const PaymentMethod = z.enum(['pix', 'cash'])
export type PaymentMethod = z.infer<typeof PaymentMethod>

export const SplitMethod = z.enum(['equal', 'amounts', 'units'])
export type SplitMethod = z.infer<typeof SplitMethod>

/** Free text kept with an entry. */
export const EntryNote = z.string().trim().min(1).max(500)

/**
 * Who outside the group an expense was paid to, in the recorder's words (the
 * court's owner, a referee): a name only, never a party, so it moves no
 * balance. Suggested from earlier expenses (`payeesOf`), never kept apart.
 */
export const Payee = z.string().trim().min(1).max(80)
export type Payee = z.infer<typeof Payee>

/**
 * How an expense is divided, as the person typed it. `units` is by weight:
 * someone who brought a guest counts twice.
 */
export const SplitInput = z.discriminatedUnion('method', [
  z.object({ method: z.literal('equal'), among: z.array(Party).min(1).max(200) }),
  z.object({
    method: z.literal('amounts'),
    shares: z
      .array(z.object({ party: Party, amount: Centavos.refine((value) => value >= 0) }))
      .min(1)
      .max(200),
  }),
  z.object({
    method: z.literal('units'),
    shares: z
      .array(z.object({ party: Party, units: z.number().int().min(1).max(100) }))
      .min(1)
      .max(200),
  }),
])
export type SplitInput = z.infer<typeof SplitInput>

/** One party's part of an expense, resolved to the centavo. */
export const Share = z.object({
  party: Party,
  amount: Centavos.refine((value) => value >= 0),
  /** The weight, when the split was by units. */
  units: z.number().int().min(1).optional(),
})
export type Share = z.infer<typeof Share>

const entryBase = {
  id: LedgerEntryId,
  groupId: GroupId,
  /** When it was recorded. */
  at: Instant,
  recordedBy: PlayerId,
  note: EntryNote.optional(),
  attachments: AttachmentList.default([]),
}

const positive = Centavos.refine((value) => value > 0, 'Amount must be positive')

export const LedgerEntry = z.discriminatedUnion('kind', [
  /** A fee: the player owes the pot. */
  z.object({
    ...entryBase,
    kind: z.literal('charge'),
    playerId: PlayerId,
    amount: positive,
    reason: ChargeReason,
    sessionId: SessionId.optional(),
    /** A championship's fee, such as registration. */
    competitionId: CompetitionId.optional(),
    /** The month a monthly fee is for. Makes charging a month repeatable safely. */
    period: BillingPeriod.optional(),
  }),
  /** Money handed from one party to another: settling up, or the pot paying someone back. */
  z.object({
    ...entryBase,
    kind: z.literal('payment'),
    from: Party,
    to: Party,
    amount: positive,
    /** How it was paid, when someone says. The caixa does not assume Pix or anything else. */
    method: PaymentMethod.optional(),
    /** The fee this pays: marking a charge as paid. Reversing the payment marks it unpaid again. */
    settles: LedgerEntryId.optional(),
    /** Settling up inside a rateio. */
    poolId: PoolId.optional(),
    /** Settling up for a pelada: it counts in that pelada's balances. */
    sessionId: SessionId.optional(),
    /** Settling up for a championship: it counts in that championship's balances. */
    competitionId: CompetitionId.optional(),
    /** An edit: this payment takes the place of an earlier one, which then counts for nothing. */
    replacesId: LedgerEntryId.optional(),
  }),
  /**
   * Money spent on something, by one party, divided among others. Paid by the
   * pot and shared by the pot means the caixa simply absorbed it.
   */
  z.object({
    ...entryBase,
    kind: z.literal('expense'),
    /** What it was, in the recorder's words. Absent: the screens name it by its category. */
    title: z.string().trim().min(1).max(80).optional(),
    category: ExpenseCategory,
    amount: positive,
    paidBy: Party,
    /** Who outside the group received it (row shape 13). */
    payee: Payee.optional(),
    /** The day it was spent, which may be before it was recorded. */
    date: LocalDate,
    method: SplitMethod,
    shares: z.array(Share).min(1),
    sessionId: SessionId.optional(),
    /** A championship's cost: referees, fields, trophies. */
    competitionId: CompetitionId.optional(),
    /** Spent inside a rateio: only its members (and the pot) take part. */
    poolId: PoolId.optional(),
    period: BillingPeriod.optional(),
    /** An edit: this entry takes the place of an earlier expense, which then counts for nothing. */
    replacesId: LedgerEntryId.optional(),
  }),
  /**
   * What the pot already held when the group began keeping its caixa here
   * (row shape 13). It is the pot's cash and nobody's debt: it moves no
   * party's position. One stands at a time (`standingOpening`); a correction
   * replaces it, a reversal takes it out.
   */
  z.object({
    ...entryBase,
    kind: z.literal('opening'),
    amount: positive,
    /** The day the pot held it. */
    date: LocalDate,
    replacesId: LedgerEntryId.optional(),
  }),
  z.object({ ...entryBase, kind: z.literal('reversal'), reversesId: LedgerEntryId }),
])
export type LedgerEntry = z.infer<typeof LedgerEntry>
export type ChargeEntry = Extract<LedgerEntry, { kind: 'charge' }>
export type PaymentEntry = Extract<LedgerEntry, { kind: 'payment' }>
export type ExpenseEntry = Extract<LedgerEntry, { kind: 'expense' }>
export type OpeningEntry = Extract<LedgerEntry, { kind: 'opening' }>
export type ReversalEntry = Extract<LedgerEntry, { kind: 'reversal' }>
/** An entry that moves money, as opposed to one that corrects another. */
export type MoneyEntry = ChargeEntry | PaymentEntry | ExpenseEntry | OpeningEntry

/* --------------------------------- Splitting ------------------------------- */

export type SplitProblem = 'duplicate' | 'mismatch'

/**
 * Resolve a split to centavos that always add up to the total. Equal shares
 * and weighted shares differ from the exact fraction by less than a centavo;
 * the leftover centavos go to the earliest parties listed, so the same input
 * always gives the same shares.
 */
export function resolveSplit(
  total: Centavos,
  split: SplitInput,
): { shares: Share[] } | { problem: SplitProblem } {
  const parties = split.method === 'equal' ? split.among : split.shares.map((share) => share.party)
  if (new Set(parties).size !== parties.length) return { problem: 'duplicate' }

  switch (split.method) {
    case 'equal': {
      const amounts = splitEvenly(total, split.among.length)
      return {
        shares: split.among.map((party, index) => ({
          party,
          amount: amounts[index] ?? centavos(0),
        })),
      }
    }
    case 'amounts': {
      const sum = split.shares.reduce((acc, share) => acc + share.amount, 0)
      if (sum !== total) return { problem: 'mismatch' }
      return { shares: split.shares.map((share) => ({ party: share.party, amount: share.amount })) }
    }
    case 'units': {
      const weight = split.shares.reduce((acc, share) => acc + share.units, 0)
      const exact = split.shares.map((share) => ({
        floor: Math.floor((total * share.units) / weight),
        rest: (total * share.units) % weight,
      }))
      let leftover = total - exact.reduce((acc, part) => acc + part.floor, 0)
      /* Largest remainder first; the earlier party wins a tie. */
      const order = exact
        .map((part, index) => ({ index, rest: part.rest }))
        .sort((a, b) => b.rest - a.rest || a.index - b.index)
      const extra = new Set<number>()
      for (const { index } of order) {
        if (leftover <= 0) break
        extra.add(index)
        leftover -= 1
      }
      return {
        shares: split.shares.map((share, index) => ({
          party: share.party,
          units: share.units,
          amount: centavos((exact[index]?.floor ?? 0) + (extra.has(index) ? 1 : 0)),
        })),
      }
    }
  }
}

/* -------------------------------- Projections ------------------------------ */

/** The opposite amount, as a plain number: a posting or a credit may go below zero. */
function negate(amount: number): number {
  return 0 - amount
}

/** Ids that no longer count: reversed, or replaced by a newer version of an expense, a payment or the opening. */
export function supersededIds(entries: readonly LedgerEntry[]): Set<LedgerEntryId> {
  const ids = new Set<LedgerEntryId>()
  for (const entry of entries) {
    if (entry.kind === 'reversal') ids.add(entry.reversesId)
    else if (entry.kind !== 'charge' && entry.replacesId !== undefined) ids.add(entry.replacesId)
  }
  return ids
}

/** Entries that move money and still count, oldest first. */
export function effectiveEntries(entries: readonly LedgerEntry[]): MoneyEntry[] {
  const superseded = supersededIds(entries)
  return entries
    .filter((entry): entry is MoneyEntry => entry.kind !== 'reversal' && !superseded.has(entry.id))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
}

/**
 * What an entry does to each party's position: positive is owing more,
 * negative is being owed more. Always adds up to zero.
 */
export function postings(entry: MoneyEntry): { party: Party; amount: number }[] {
  switch (entry.kind) {
    case 'charge':
      return [
        { party: entry.playerId, amount: entry.amount },
        { party: 'pot', amount: negate(entry.amount) },
      ]
    case 'payment':
      return [
        { party: entry.from, amount: negate(entry.amount) },
        { party: entry.to, amount: entry.amount },
      ]
    case 'expense':
      return [
        { party: entry.paidBy, amount: negate(entry.amount) },
        ...entry.shares.map((share) => ({ party: share.party, amount: share.amount })),
      ]
    /* The pot's own cash from before: nobody owes it and it owes nobody. */
    case 'opening':
      return []
  }
}

/** What one entry means for one party, netted: positive costs them, negative is owed to them. */
export function effectOn(entry: MoneyEntry, party: Party): number {
  return postings(entry).reduce(
    (sum, posting) => sum + (posting.party === party ? posting.amount : 0),
    0,
  )
}

/** Whether a party appears in an entry at all, even with a net of zero. */
export function involves(entry: LedgerEntry, party: Party): boolean {
  switch (entry.kind) {
    case 'charge':
      return party === 'pot' || entry.playerId === party
    case 'payment':
      return entry.from === party || entry.to === party
    case 'expense':
      return entry.paidBy === party || entry.shares.some((share) => share.party === party)
    case 'opening':
      return party === 'pot'
    case 'reversal':
      return false
  }
}

/** Every party's position: positive owes, negative is owed. Parties at zero are left out. */
export function positions(entries: readonly LedgerEntry[]): Map<Party, Centavos> {
  const totals = new Map<Party, number>()
  for (const entry of effectiveEntries(entries)) {
    for (const posting of postings(entry)) {
      totals.set(posting.party, (totals.get(posting.party) ?? 0) + posting.amount)
    }
  }
  return new Map(
    [...totals]
      .filter(([, total]) => total !== 0)
      .map(([party, total]) => [party, centavos(total)]),
  )
}

/** What each player owes (positive) or is owed (negative). The pot is left out. */
export function balances(entries: readonly LedgerEntry[]): Map<PlayerId, Centavos> {
  const result = new Map<PlayerId, Centavos>()
  for (const [party, amount] of positions(entries)) {
    if (party !== 'pot') result.set(party, amount)
  }
  return result
}

/**
 * The money the pot should be holding: what it held at the opening and what
 * was paid into it, less what it paid out. Can go below zero when the pot is
 * recorded spending more than it had.
 */
export function potCash(entries: readonly LedgerEntry[]): Centavos {
  let cash = 0
  for (const entry of effectiveEntries(entries)) {
    if (entry.kind === 'opening') cash += entry.amount
    if (entry.kind === 'payment') {
      if (entry.to === 'pot') cash += entry.amount
      if (entry.from === 'pot') cash -= entry.amount
    }
    if (entry.kind === 'expense' && entry.paidBy === 'pot') cash -= entry.amount
  }
  return centavos(cash)
}

export type LedgerSummary = {
  /** What the pot held when the caixa began here: zero when none stands. */
  opening: Centavos
  /** Everything players still owe. */
  outstanding: Centavos
  /** Everything paid into the pot. */
  received: Centavos
  /** Everything the pot spent. */
  spent: Centavos
  /** What the pot should be holding. */
  cash: Centavos
  debtors: number
}

export function summarize(entries: readonly LedgerEntry[]): LedgerSummary {
  const effective = effectiveEntries(entries)
  const owed = [...balances(entries).values()].filter((balance) => balance > 0)
  let opening = 0
  let received = 0
  let spent = 0
  for (const entry of effective) {
    if (entry.kind === 'opening') opening += entry.amount
    if (entry.kind === 'payment' && entry.to === 'pot') received += entry.amount
    if (entry.kind === 'expense' && entry.paidBy === 'pot') spent += entry.amount
  }
  return {
    opening: centavos(opening),
    outstanding: centavos(owed.reduce((sum, balance) => sum + balance, 0)),
    received: centavos(received),
    spent: centavos(spent),
    cash: potCash(entries),
    debtors: owed.length,
  }
}

export type Transfer = { from: Party; to: Party; amount: Centavos }

/**
 * Who should pay whom so that everyone is even, in few payments: the largest
 * debt goes to the largest credit first. Ties are broken by party, so the plan
 * is stable between renders and devices.
 */
export function settlePlan(current: ReadonlyMap<Party, Centavos>): Transfer[] {
  const owing = [...current]
    .filter(([, amount]) => amount > 0)
    .map(([party, amount]) => ({ party, left: Number(amount) }))
    .sort((a, b) => b.left - a.left || a.party.localeCompare(b.party))
  const owed = [...current]
    .filter(([, amount]) => amount < 0)
    .map(([party, amount]) => ({ party, left: negate(amount) }))
    .sort((a, b) => b.left - a.left || a.party.localeCompare(b.party))
  const plan: Transfer[] = []
  let i = 0
  let j = 0
  while (i < owing.length && j < owed.length) {
    const debtor = owing[i]
    const creditor = owed[j]
    if (!debtor || !creditor) break
    const amount = Math.min(debtor.left, creditor.left)
    plan.push({ from: debtor.party, to: creditor.party, amount: centavos(amount) })
    debtor.left -= amount
    creditor.left -= amount
    if (debtor.left === 0) i += 1
    if (creditor.left === 0) j += 1
  }
  return plan
}

/**
 * Who owes whom, pair by pair, without simplifying: what each person shared
 * is owed to whoever paid it, fees are owed to the pot, and payments between
 * two parties net against their pair only. Largest first.
 */
export function pairwiseDebts(entries: readonly LedgerEntry[]): Transfer[] {
  /* Keyed by the pair in a fixed order; positive means the first owes the second. */
  const pairs = new Map<string, { a: Party; b: Party; amount: number }>()
  function owe(debtor: Party, creditor: Party, amount: number) {
    if (debtor === creditor || amount === 0) return
    const [a, b, sign] = debtor < creditor ? [debtor, creditor, 1] : [creditor, debtor, -1]
    const key = `${a}\u0000${b}`
    const pair = pairs.get(key) ?? { a, b, amount: 0 }
    pair.amount += sign * amount
    pairs.set(key, pair)
  }
  for (const entry of effectiveEntries(entries)) {
    switch (entry.kind) {
      case 'charge':
        owe(entry.playerId, 'pot', entry.amount)
        break
      case 'payment':
        owe(entry.from, entry.to, negate(entry.amount))
        break
      case 'expense':
        for (const share of entry.shares) owe(share.party, entry.paidBy, share.amount)
        break
      case 'opening':
        break
    }
  }
  return [...pairs.values()]
    .filter((pair) => pair.amount !== 0)
    .map((pair) =>
      pair.amount > 0
        ? { from: pair.a, to: pair.b, amount: centavos(pair.amount) }
        : { from: pair.b, to: pair.a, amount: centavos(-pair.amount) },
    )
    .sort((x, y) => y.amount - x.amount || x.from.localeCompare(y.from) || x.to.localeCompare(y.to))
}

/** The charges marked as paid: each one a payment that settles it and still counts. */
export function paidCharges(entries: readonly LedgerEntry[]): Map<LedgerEntryId, PaymentEntry> {
  const paid = new Map<LedgerEntryId, PaymentEntry>()
  for (const entry of effectiveEntries(entries)) {
    if (entry.kind === 'payment' && entry.settles !== undefined) paid.set(entry.settles, entry)
  }
  return paid
}

/** The opening that stands, if any: at most one counts at a time. */
export function standingOpening(entries: readonly LedgerEntry[]): OpeningEntry | undefined {
  return effectiveEntries(entries).find((entry): entry is OpeningEntry => entry.kind === 'opening')
}

/**
 * The names expenses were paid to, most used first, then the latest: what
 * the expense form suggests, so the court's owner is typed once.
 */
export function payeesOf(entries: readonly LedgerEntry[]): Payee[] {
  const seen = new Map<string, { name: Payee; uses: number; last: string }>()
  for (const entry of effectiveEntries(entries)) {
    if (entry.kind !== 'expense' || entry.payee === undefined) continue
    const key = entry.payee.toLocaleLowerCase('pt-BR')
    const known = seen.get(key)
    if (known === undefined) seen.set(key, { name: entry.payee, uses: 1, last: entry.at })
    else seen.set(key, { name: entry.payee, uses: known.uses + 1, last: entry.at })
  }
  return [...seen.values()]
    .sort((a, b) => b.uses - a.uses || b.last.localeCompare(a.last) || a.name.localeCompare(b.name))
    .map((payee) => payee.name)
}

/** The months whose fee has been charged and not taken back. */
export function chargedPeriods(entries: readonly LedgerEntry[]): Set<BillingPeriod> {
  const periods = new Set<BillingPeriod>()
  for (const entry of effectiveEntries(entries)) {
    if (entry.kind === 'charge' && entry.reason === 'monthly' && entry.period !== undefined) {
      periods.add(entry.period)
    }
  }
  return periods
}

/* ---------------------------------- Rateios -------------------------------- */

const distinctPlayers = z
  .array(PlayerId)
  .min(1)
  .max(200)
  .refine((ids) => new Set(ids).size === ids.length, 'Members must be distinct')

/**
 * A rateio, as a Splitwise group inside the caixa: a name and the people who
 * share its expenses (a churrasco, a trip, the bets of one season). Its
 * balances are a view of the ledger, like any other.
 */
export const Pool = z.object({
  id: PoolId,
  groupId: GroupId,
  name: z.string().trim().min(1).max(60),
  members: distinctPlayers,
  createdBy: PlayerId,
  createdAt: Instant,
})
export type Pool = z.infer<typeof Pool>

/** The members of a rateio, as a command sends them. */
export const PoolMembers = distinctPlayers

/** Only a rateio's members, and the pot, take part in what is spent or paid inside it. */
export function poolProblem(
  pool: Pick<Pool, 'members'>,
  parties: readonly Party[],
): 'outsider' | undefined {
  const members = new Set<Party>(pool.members)
  return parties.every((party) => party === 'pot' || members.has(party)) ? undefined : 'outsider'
}

/** Organizers manage every rateio; a member who may record, the ones they created. */
export function mayEditPool(access: LedgerAccess, actor: PlayerId, pool: Pick<Pool, 'createdBy'>) {
  return access.manage || (access.recordOwn && pool.createdBy === actor)
}

/** Who sees a rateio in the list: organizers, members who see everything, and its own members. */
export function seesPool(access: LedgerAccess, viewer: PlayerId, pool: Pick<Pool, 'members'>) {
  return access.sees === 'everything' || access.manage || pool.members.includes(viewer)
}

/* ---------------------------------- Access --------------------------------- */

/** What a group lets its members do and see in the caixa. Organizers always do and see all. */
export const LedgerSettings = z.object({
  /** Who records expenses: organizers only, or also members, for what they paid themselves. */
  recording: z.enum(['organizers', 'members']),
  /** What a member sees besides their own position: nothing, where the pot's money went, or everyone's balances too. */
  visibility: z.enum(['own', 'spending', 'everything']),
})
export type LedgerSettings = z.infer<typeof LedgerSettings>
export type LedgerVisibility = LedgerSettings['visibility']

export const defaultLedgerSettings: LedgerSettings = {
  recording: 'organizers',
  visibility: 'spending',
}

export type LedgerAccess = {
  /** Record, correct and reverse anything, for anyone. */
  manage: boolean
  /** Record expenses one paid and payments one made to another player; correct one's own. */
  recordOwn: boolean
  /** What one sees beyond one's own position. `none`: not even that. */
  sees: LedgerVisibility | 'none'
}

export function ledgerAccess(standing: Standing, settings: LedgerSettings): LedgerAccess {
  switch (standing) {
    case 'admin':
      return { manage: true, recordOwn: true, sees: 'everything' }
    case 'member':
      return {
        manage: false,
        recordOwn: settings.recording === 'members',
        sees: settings.visibility,
      }
    /* A guest settles what they owe and sees nothing of the group's money. */
    case 'guest':
      return { manage: false, recordOwn: false, sees: 'own' }
    case 'outsider':
      return { manage: false, recordOwn: false, sees: 'none' }
  }
}

/**
 * A member records only what came out of their own pocket, and cannot make the
 * pot pay or absorb anything: that is spending the group's money.
 */
export function mayRecordExpense(
  access: LedgerAccess,
  actor: PlayerId,
  expense: { paidBy: Party; shares: readonly { party: Party }[] },
): boolean {
  if (access.manage) return true
  return (
    access.recordOwn &&
    expense.paidBy === actor &&
    expense.shares.every((share) => share.party !== 'pot')
  )
}

/** A member records a payment they made to another player. What reaches the pot, an organizer confirms. */
export function mayRecordPayment(
  access: LedgerAccess,
  actor: PlayerId,
  payment: { from: Party; to: Party },
): boolean {
  if (access.manage) return true
  return access.recordOwn && payment.from === actor && payment.to !== 'pot'
}

/** The opening is the pot's own money: only who manages the caixa sets or corrects it. */
export function mayRecordOpening(access: LedgerAccess): boolean {
  return access.manage
}

/** Organizers correct anything; a member, the entries they recorded themselves. Charges and the opening are the organizers'. */
export function mayAmend(access: LedgerAccess, actor: PlayerId, entry: LedgerEntry): boolean {
  if (access.manage) return true
  return (
    access.recordOwn &&
    entry.recordedBy === actor &&
    entry.kind !== 'charge' &&
    entry.kind !== 'opening'
  )
}

/**
 * The entries that still count for a pelada or a championship. While there
 * are any, it is not deleted: money is reversed in the caixa, where it is
 * seen, and never goes away with what it was for.
 */
export function standingEntriesFor(
  entries: readonly LedgerEntry[],
  target: { sessionId: SessionId } | { competitionId: CompetitionId },
): MoneyEntry[] {
  return effectiveEntries(entries).filter((entry) =>
    'sessionId' in target
      ? 'sessionId' in entry && entry.sessionId === target.sessionId
      : 'competitionId' in entry && entry.competitionId === target.competitionId,
  )
}
