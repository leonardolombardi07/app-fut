import {
  Centavos,
  ChargeReason,
  CompetitionId,
  LedgerEntryId,
  LocalDate,
  Party,
  PlayerId,
  SessionId,
  type ExpenseCategory,
  type GroupId,
  type LedgerView,
  type PaymentClaim,
  type QueryResult,
  type Transfer,
} from '@repo/domain'
import { type Filters } from './filters'
import { type Fee } from './model'

type Answer = QueryResult<'groupMoney'>

/** The month whose fee the caixa offers to charge: this one, or the next once this one is. */
export type MonthlyFee = { period: string; state: 'due' | 'done' }

/** One view of the caixa as the server counted it, in the screen's types. */
export type ServedView = {
  /** The entries the reader sees there. */
  entries: number
  spent: number
  balances: ReadonlyMap<PlayerId, Centavos>
  debts: readonly Transfer[]
  positions: ReadonlyMap<Party, Centavos>
  /** The fees the reader sees there: how many, how many are paid, what they come to. */
  fees: { count: number; paid: number; amount: number }
  /** What the players carry of what was spent there, and how many people carry it. */
  shared: { amount: number; people: number }
}

/** The caixa as the server counted it (`groupMoney`), in the screen's types. */
export type ServedMoney = {
  myBalance: Centavos
  /** The pot's cash: to who sees the group's spending. */
  cash: Centavos | undefined
  /** What the pot began with here, part of `cash`: absent when none stands or the reader sees no cash. */
  opening: Centavos | undefined
  /** Names expenses were paid to outside the group, to suggest: to who may record one. */
  payees: readonly string[]
  /** What players still owe: to who sees everyone's money. */
  outstanding: Centavos | undefined
  spentThisMonth: number
  byCategory: readonly { category: ExpenseCategory; amount: number }[]
  monthly: MonthlyFee | undefined
  /** Spent in each pelada, championship and rateio with spending, by id. */
  spentOn: ReadonlyMap<string, number>
  /** Still missing in each place, by id: to who sees everyone's money. */
  pendingOn: ReadonlyMap<string, number>
  /** The fees not marked paid: everyone's to who sees everything, else the reader's. */
  fees: readonly Fee[]
  /** The payment claims still open for the reader (`openClaims`). */
  claims: readonly PaymentClaim[]
  view: ServedView | undefined
}

function viewOf(served: NonNullable<Answer['inView']>): ServedView {
  return {
    entries: served.entries,
    spent: served.spent,
    balances: new Map(served.balances.map((row) => [row.playerId, Centavos.parse(row.balance)])),
    debts: served.pairwiseDebts.map((debt) => ({
      from: Party.parse(debt.from),
      to: Party.parse(debt.to),
      amount: Centavos.parse(debt.amount),
    })),
    positions: new Map(
      served.positions.map((row) => [Party.parse(row.party), Centavos.parse(row.amount)]),
    ),
    /* An older server leaves these out: nothing counted is shown as nothing. */
    fees: served.fees ?? { count: 0, paid: 0, amount: 0 },
    shared: served.shared ?? { amount: 0, people: 0 },
  }
}

/* A fee of a reason this build does not know (a newer server) is left out, not guessed. */
function feeOf(groupId: GroupId, row: Answer['unpaidCharges'][number]): Fee[] {
  const reason = ChargeReason.safeParse(row.reason)
  if (!reason.success) return []
  return [
    {
      id: LedgerEntryId.parse(row.entryId),
      groupId,
      playerId: PlayerId.parse(row.playerId),
      amount: Centavos.parse(row.amount),
      reason: reason.data,
      ...(row.period === undefined ? {} : { period: row.period }),
      ...(row.sessionId === undefined ? {} : { sessionId: SessionId.parse(row.sessionId) }),
      ...(row.competitionId === undefined
        ? {}
        : { competitionId: CompetitionId.parse(row.competitionId) }),
    },
  ]
}

export function servedMoney(groupId: GroupId, answer: Answer): ServedMoney {
  const [now, next] = answer.monthly ?? []
  const monthly = now?.state === 'done' && next !== undefined ? next : now
  return {
    myBalance: Centavos.parse(answer.myBalance),
    cash: answer.pot === undefined ? undefined : Centavos.parse(answer.pot.cash),
    opening: answer.pot?.opening === undefined ? undefined : Centavos.parse(answer.pot.opening),
    payees: answer.payees ?? [],
    outstanding: answer.outstanding === undefined ? undefined : Centavos.parse(answer.outstanding),
    spentThisMonth: answer.monthSpent?.total ?? 0,
    byCategory: answer.monthSpent?.byCategory ?? [],
    monthly,
    spentOn: new Map(
      (answer.places ?? []).flatMap((place) => (place.spent > 0 ? [[place.id, place.spent]] : [])),
    ),
    pendingOn: new Map(
      (answer.places ?? []).flatMap((place) =>
        place.pending === undefined ? [] : [[place.id, place.pending]],
      ),
    ),
    fees: answer.unpaidCharges.flatMap((row) => feeOf(groupId, row)),
    claims: answer.claims ?? [],
    view: answer.inView === undefined ? undefined : viewOf(answer.inView),
  }
}

/** The caixa's filters as `groupMoney`'s view: the home and the whole list are no place. */
export function viewOfFilters(filters: Filters): LedgerView {
  const { scope } = filters
  return {
    ...(scope.kind === 'session' || scope.kind === 'competition' || scope.kind === 'pool'
      ? { scope }
      : {}),
    ...(filters.from === undefined ? {} : { from: LocalDate.parse(filters.from) }),
    ...(filters.to === undefined ? {} : { to: LocalDate.parse(filters.to) }),
    ...(filters.person === undefined ? {} : { person: filters.person }),
    ...(filters.category === undefined ? {} : { category: filters.category }),
  }
}
