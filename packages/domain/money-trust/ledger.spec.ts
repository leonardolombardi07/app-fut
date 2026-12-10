import { describe, expect, it } from 'vitest'
import {
  GroupId,
  Instant,
  LedgerEntryId,
  LocalDate,
  PlayerId,
  SessionId,
  balances,
  centavos,
  chargedPeriods,
  defaultLedgerSettings,
  effectOn,
  effectiveEntries,
  ledgerAccess,
  mayAmend,
  mayEditPool,
  mayRecordExpense,
  mayRecordPayment,
  pairwiseDebts,
  paidCharges,
  poolProblem,
  positions,
  postings,
  potCash,
  resolveSplit,
  seesPool,
  settlePlan,
  standingEntriesFor,
  summarize,
  type ChargeEntry,
  type ExpenseEntry,
  type LedgerEntry,
  type Party,
  type PaymentEntry,
  type ReversalEntry,
  type SplitInput,
} from '../src/index'

/*
 * The caixa's projections (architecture.md section 20): every entry is zero
 * sum, reversals and replacements take an entry out without touching it, and
 * balances, the pot's cash and the totals are read from the entries alone.
 */

const groupId = GroupId.parse('group')
const organizer = PlayerId.parse('organizer')
const leo = PlayerId.parse('leo')
const ana = PlayerId.parse('ana')
const bia = PlayerId.parse('bia')
const day = LocalDate.parse('2026-11-20')
const session = SessionId.parse('session')

function at(minute: number): Instant {
  return Instant.parse(`2026-11-20T21:${String(minute).padStart(2, '0')}:00.000Z`)
}

const base = { groupId, recordedBy: organizer, attachments: [] }

function charge(id: string, minute: number, playerId: PlayerId, amount: number): ChargeEntry {
  return {
    ...base,
    id: LedgerEntryId.parse(id),
    at: at(minute),
    kind: 'charge',
    playerId,
    amount: centavos(amount),
    reason: 'dropIn',
  }
}

function payment(
  id: string,
  minute: number,
  from: Party,
  to: Party,
  amount: number,
  more: Partial<PaymentEntry> = {},
): PaymentEntry {
  return {
    ...base,
    id: LedgerEntryId.parse(id),
    at: at(minute),
    kind: 'payment',
    from,
    to,
    amount: centavos(amount),
    ...more,
  }
}

function expense(
  id: string,
  minute: number,
  paidBy: Party,
  amount: number,
  split: SplitInput,
  more: Partial<ExpenseEntry> = {},
): ExpenseEntry {
  const resolved = resolveSplit(centavos(amount), split)
  if ('problem' in resolved) throw new Error(resolved.problem)
  return {
    ...base,
    id: LedgerEntryId.parse(id),
    at: at(minute),
    kind: 'expense',
    category: 'equipment',
    amount: centavos(amount),
    paidBy,
    date: day,
    method: split.method,
    shares: resolved.shares,
    ...more,
  }
}

function reversal(id: string, minute: number, target: string): ReversalEntry {
  return {
    ...base,
    id: LedgerEntryId.parse(id),
    at: at(minute),
    kind: 'reversal',
    reversesId: LedgerEntryId.parse(target),
  }
}

/** Frozen all the way down: an entry is never edited, by a command or by a projection. */
function deepFreeze<Value>(value: Value): Value {
  if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) deepFreeze(inner)
    Object.freeze(value)
  }
  return value
}

/** A month of a group's caixa: fees, a payment, a shared ball, the court, and a reversed mistake. */
const month: readonly LedgerEntry[] = deepFreeze([
  charge('c-leo', 1, leo, 3000),
  charge('c-ana', 2, ana, 3000),
  payment('p-leo', 3, leo, 'pot', 3000, { settles: LedgerEntryId.parse('c-leo'), method: 'pix' }),
  charge('c-wrong', 4, ana, 9999),
  reversal('r-wrong', 5, 'c-wrong'),
  expense('e-ball', 6, ana, 10000, { method: 'equal', among: [ana, leo, bia] }),
  expense(
    'e-court',
    7,
    'pot',
    80000,
    { method: 'equal', among: ['pot'] },
    { category: 'court', sessionId: session },
  ),
])

function sum(values: Iterable<number>): number {
  let total = 0
  for (const value of values) total += value
  return total
}

describe('postings and positions', () => {
  it('keeps every entry zero sum, so all positions add up to nothing', () => {
    for (const entry of effectiveEntries(month)) {
      expect(sum(postings(entry).map((posting) => posting.amount))).toBe(0)
    }
    expect(sum(positions(month).values())).toBe(0)
  })

  it('makes the payer of a shared expense owed by the others', () => {
    const ball = month.find((entry) => entry.id === 'e-ball')
    if (ball?.kind !== 'expense') throw new Error('ball')
    expect(positions([ball])).toEqual(
      new Map<Party, number>([
        [ana, -6666],
        [leo, 3333],
        [bia, 3333],
      ]),
    )
    expect(effectOn(ball, bia)).toBe(3333)
  })

  it('lets the pot absorb what it paid for itself, moving only its cash', () => {
    const court = month.filter((entry) => entry.id === 'e-court')
    expect(positions(court).size).toBe(0)
    expect(potCash(court)).toBe(-80000)
  })
})

describe('reversals and replacements', () => {
  it('takes a reversed entry out of every total, and the entry itself stays as it was', () => {
    /* Her fee and her part of the ball, less the ball she paid: the 9999 never counts. */
    expect(balances(month).get(ana)).toBe(3000 + 3334 - 10000)
    expect(effectiveEntries(month).map((entry) => entry.id)).not.toContain('c-wrong')
    /* `month` is frozen: a projection that wrote to an entry would have thrown. */
    expect(Object.isFrozen(month.find((entry) => entry.id === 'c-wrong'))).toBe(true)
  })

  it('counts an edit of an expense or a payment in place of the version it replaces', () => {
    const ball = month.find((entry) => entry.id === 'e-ball')
    if (ball?.kind !== 'expense') throw new Error('ball')
    const edited = expense(
      'e-ball-2',
      8,
      ana,
      9000,
      { method: 'equal', among: [leo, bia] },
      { replacesId: ball.id },
    )
    expect(positions([ball, edited])).toEqual(
      new Map<Party, number>([
        [ana, -9000],
        [leo, 4500],
        [bia, 4500],
      ]),
    )
    const first = payment('p-1', 1, leo, ana, 1000)
    const second = payment('p-2', 2, leo, ana, 1500, { replacesId: first.id })
    expect(effectiveEntries([first, second]).map((entry) => entry.id)).toEqual(['p-2'])
    expect(balances([first, second]).get(leo)).toBe(-1500)
  })

  it('marks a fee unpaid again when its payment is reversed', () => {
    expect(paidCharges(month).has(LedgerEntryId.parse('c-leo'))).toBe(true)
    const unmarked = [...month, reversal('r-paid', 9, 'p-leo')]
    expect(paidCharges(unmarked).has(LedgerEntryId.parse('c-leo'))).toBe(false)
    expect(balances(unmarked).get(leo)).toBe(3000 + 3333)
  })

  it('knows which months were charged, until a fee is reversed', () => {
    const fee: ChargeEntry = {
      ...charge('m-1', 1, leo, 12000),
      reason: 'monthly',
      period: '2026-11',
    }
    expect([...chargedPeriods([fee])]).toEqual(['2026-11'])
    expect(chargedPeriods([fee, reversal('m-1r', 2, 'm-1')]).size).toBe(0)
  })

  it('leaves a pelada with no standing money once every entry of it is reversed', () => {
    expect(standingEntriesFor(month, { sessionId: session }).map((entry) => entry.id)).toEqual([
      'e-court',
    ])
    expect(
      standingEntriesFor([...month, reversal('r-court', 9, 'e-court')], { sessionId: session }),
    ).toEqual([])
  })
})

describe('the totals', () => {
  it('summarizes what is owed, received, spent and in the pot', () => {
    expect(summarize(month)).toEqual({
      outstanding: 3333 + 3333,
      received: 3000,
      spent: 80000,
      cash: 3000 - 80000,
      debtors: 2,
    })
  })

  it('plans payments that leave everyone even, fewer than there are parties', () => {
    const current = positions(month)
    const plan = settlePlan(current)
    const after = new Map<Party, number>(current)
    for (const transfer of plan) {
      expect(transfer.amount).toBeGreaterThan(0)
      after.set(transfer.from, (after.get(transfer.from) ?? 0) - transfer.amount)
      after.set(transfer.to, (after.get(transfer.to) ?? 0) + transfer.amount)
    }
    expect([...after.values()].every((amount) => amount === 0)).toBe(true)
    expect(plan.length).toBeLessThan(current.size)
  })

  it('keeps debts pair by pair, and they net to the same positions', () => {
    const debts = pairwiseDebts(month)
    expect(debts).toContainEqual({ from: ana, to: 'pot', amount: 3000 })
    expect(debts).toContainEqual({ from: leo, to: ana, amount: 3333 })
    const net = new Map<Party, number>()
    for (const debt of debts) {
      net.set(debt.from, (net.get(debt.from) ?? 0) + debt.amount)
      net.set(debt.to, (net.get(debt.to) ?? 0) - debt.amount)
    }
    for (const [party, amount] of positions(month)) expect(net.get(party)).toBe(amount)
  })
})

describe('resolveSplit', () => {
  const among = [leo, ana, bia]

  it('resolves to the centavo, leftovers to the first listed', () => {
    expect(resolveSplit(centavos(100), { method: 'equal', among })).toEqual({
      shares: [
        { party: leo, amount: 34 },
        { party: ana, amount: 33 },
        { party: bia, amount: 33 },
      ],
    })
  })

  it('always adds up to the total, whatever the method', () => {
    for (let total = 1; total < 2000; total += 37) {
      const splits: SplitInput[] = [
        { method: 'equal', among: [leo, ana, bia, 'pot'] },
        {
          method: 'units',
          shares: [
            { party: leo, units: 3 },
            { party: ana, units: 7 },
            { party: 'pot', units: 1 },
          ],
        },
      ]
      for (const split of splits) {
        const result = resolveSplit(centavos(total), split)
        if ('problem' in result) throw new Error(result.problem)
        expect(sum(result.shares.map((share) => share.amount))).toBe(total)
      }
    }
  })

  it('refuses amounts that do not add up and a party listed twice', () => {
    expect(
      resolveSplit(centavos(100), {
        method: 'amounts',
        shares: [
          { party: leo, amount: centavos(60) },
          { party: 'pot', amount: centavos(30) },
        ],
      }),
    ).toEqual({ problem: 'mismatch' })
    expect(resolveSplit(centavos(100), { method: 'equal', among: [leo, leo] })).toEqual({
      problem: 'duplicate',
    })
  })
})

describe('who may record and correct', () => {
  const ball = { paidBy: leo, shares: [{ party: ana }] }

  it('lets only organizers manage, whatever the settings say', () => {
    for (const recording of ['organizers', 'members'] as const) {
      for (const visibility of ['own', 'spending', 'everything'] as const) {
        const settings = { recording, visibility }
        expect(ledgerAccess('admin', settings)).toEqual({
          manage: true,
          recordOwn: true,
          sees: 'everything',
        })
        expect(ledgerAccess('member', settings).manage).toBe(false)
        expect(ledgerAccess('guest', settings)).toEqual({
          manage: false,
          recordOwn: false,
          sees: 'own',
        })
        expect(ledgerAccess('outsider', settings).sees).toBe('none')
      }
    }
  })

  it('lets a member record only what came out of their own pocket, never the pot', () => {
    const closed = ledgerAccess('member', defaultLedgerSettings)
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    expect(mayRecordExpense(closed, leo, ball)).toBe(false)
    expect(mayRecordExpense(open, leo, ball)).toBe(true)
    expect(mayRecordExpense(open, ana, ball)).toBe(false)
    expect(mayRecordExpense(open, leo, { paidBy: leo, shares: [{ party: 'pot' }] })).toBe(false)
    expect(mayRecordExpense(open, leo, { paidBy: 'pot', shares: [{ party: leo }] })).toBe(false)
  })

  it('lets a member record a payment they made to another player, never to the pot', () => {
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    expect(mayRecordPayment(open, leo, { from: leo, to: ana })).toBe(true)
    expect(mayRecordPayment(open, leo, { from: leo, to: 'pot' })).toBe(false)
    expect(mayRecordPayment(open, leo, { from: ana, to: leo })).toBe(false)
    const guest = ledgerAccess('guest', { recording: 'members', visibility: 'everything' })
    expect(mayRecordPayment(guest, leo, { from: leo, to: ana })).toBe(false)
  })

  it('lets a member correct only what they recorded, and never a charge', () => {
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    const own = { ...payment('p', 1, leo, ana, 100), recordedBy: leo }
    expect(mayAmend(open, leo, own)).toBe(true)
    expect(mayAmend(open, ana, own)).toBe(false)
    expect(mayAmend(open, leo, { ...charge('c', 1, leo, 100), recordedBy: leo })).toBe(false)
    expect(mayAmend(ledgerAccess('member', defaultLedgerSettings), leo, own)).toBe(false)
  })

  it('keeps a rateio to its members and the pot, edited by organizers or its maker', () => {
    const pool = { members: [leo, ana], createdBy: leo }
    expect(poolProblem(pool, [leo, 'pot'])).toBeUndefined()
    expect(poolProblem(pool, [leo, bia])).toBe('outsider')
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    expect(mayEditPool(open, leo, pool)).toBe(true)
    expect(mayEditPool(open, ana, pool)).toBe(false)
    expect(seesPool(open, ana, pool)).toBe(true)
    expect(seesPool(open, bia, pool)).toBe(false)
  })
})
