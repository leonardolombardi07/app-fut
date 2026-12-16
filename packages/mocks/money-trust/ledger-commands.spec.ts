import {
  AttendanceId,
  BookingId,
  Centavos,
  CourtId,
  Instant,
  PlayerId,
  SessionId,
  VenueId,
  balances,
  isPublicCommand,
  positions,
  presetFor,
  queries,
  type CommandName,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { appendsOnly, harness, ids, people, start, type Harness } from './fixture'

/*
 * The caixa's commands, run through the real handlers (the ones the API runs)
 * as production runs them: `simulatedChecks` off. Who may move money, what
 * rows are written, that a money row is never edited, that a refused command
 * writes nothing, and that a resent command id is applied once
 * (architecture.md sections 5 and 20).
 */

const group = ids.group

function payment(entryId: string, from: string, to: string, amount: number, more: object = {}) {
  return { entryId, groupId: group, from, to, amount, method: 'cash', ...more }
}

function charge(entryId: string, playerId: string, amount: number) {
  return { entryId, groupId: group, playerId, amount, reason: 'other' }
}

function expense(entryId: string, paidBy: string, amount: number, among: string[], more = {}) {
  return {
    entryId,
    groupId: group,
    category: 'equipment',
    amount,
    paidBy,
    date: '2026-12-10',
    split: { method: 'equal', among },
    ...more,
  }
}

function row(world: Harness, id: string) {
  return world.ledger().find((entry) => entry.id === id)
}

function sumOf(values: Iterable<number>): number {
  let total = 0
  for (const value of values) total += value
  return total
}

describe('recording money', () => {
  it('appends what an organizer records, stamped by the server, once per command id', () => {
    const world = harness()
    const added = appendsOnly(world, () => {
      world.ok('registerPayment', payment('pay-1', people.member, 'pot', 2400), 'admin', 'same')
      /* The same command again, even with another body, is acknowledged and not applied. */
      world.ok('registerPayment', payment('pay-1', people.member, 'pot', 9999), 'admin', 'same')
      world.ok('registerPayment', payment('pay-2', people.member, 'pot', 9999), 'admin', 'same')
    })
    expect(added).toEqual([
      {
        id: 'pay-1',
        groupId: group,
        at: start,
        recordedBy: people.admin,
        kind: 'payment',
        from: people.member,
        to: 'pot',
        amount: 2400,
        method: 'cash',
        attachments: [],
      },
    ])
  })

  it("keeps a command id its caller's: another caller's same id is a command of its own", () => {
    const world = harness()
    const added = appendsOnly(world, () => {
      world.ok('registerPayment', payment('pay-1', people.member, 'pot', 2400), 'admin', 'same')
      /* Another organizer, in another group, happens on the same id: written, not acknowledged. */
      world.ok(
        'registerPayment',
        { ...payment('pay-2', people.otherAdmin, 'pot', 1500), groupId: ids.otherGroup },
        'otherAdmin',
        'same',
      )
    })
    expect(added).toMatchObject([
      { id: 'pay-1', groupId: group, amount: 2400 },
      { id: 'pay-2', groupId: ids.otherGroup, amount: 1500 },
    ])
  })

  it('refuses, writing nothing, whoever may not move this money', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    /* Recording is the organizers' in this group (the default). */
    world.refused('registerPayment', payment('p', people.member, 'pot', 100), 'member', 'forbidden')
    world.refused(
      'registerPayment',
      payment('p', people.member, people.dropIn, 100),
      'member',
      'forbidden',
    )
    world.refused(
      'recordExpense',
      expense('e', people.member, 100, [people.member, people.dropIn]),
      'member',
      'forbidden',
    )
    world.refused('registerPayment', payment('p', people.guest, 'pot', 100), 'guest', 'forbidden')
    world.refused('addCharge', charge('c', people.member, 100), 'member', 'forbidden')
    world.refused('reverseEntry', { entryId: 'r', targetId: 'fee' }, 'member', 'forbidden')
    world.refused('splitCourt', { entryId: 'e', sessionId: ids.live }, 'member', 'forbidden')
    world.refused('chargeMonthly', { groupId: group, period: '2026-12' }, 'member', 'forbidden')
    world.refused('chargeDropIns', { sessionId: ids.live }, 'guest', 'forbidden')
    /* Someone outside the group, an organizer of another included. */
    world.refused(
      'registerPayment',
      payment('p', people.outsider, 'pot', 100),
      'outsider',
      'forbidden',
    )
    world.refused('addCharge', charge('c', people.member, 100), 'otherAdmin', 'forbidden')
    world.refused('reverseEntry', { entryId: 'r', targetId: 'fee' }, 'otherAdmin', 'forbidden')
    world.refused(
      'registerPayment',
      payment('p', people.member, 'pot', 100),
      null,
      'unauthenticated',
    )
  })

  it('refuses, writing nothing, money that does not add up or names someone outside', () => {
    const world = harness()
    world.refused('registerPayment', payment('p', people.member, 'pot', 0), 'admin', 'invalid')
    world.refused('registerPayment', payment('p', people.member, 'pot', 10.5), 'admin', 'invalid')
    /* Above R$ 100.000,00 in one entry: refused as invalid, never a failure of the server. */
    world.refused(
      'registerPayment',
      payment('p', people.member, 'pot', 10_000_001),
      'admin',
      'invalid',
    )
    world.refused('addCharge', charge('c', people.member, 1e20), 'admin', 'invalid')
    world.refused(
      'recordExpense',
      expense('e', people.admin, 10_000_001, [people.admin, people.member]),
      'admin',
      'invalid',
    )
    world.refused('setGroupFees', { groupId: group, monthlyFee: 10_000_001 }, 'admin', 'invalid')
    world.refused('registerPayment', payment('p', 'pot', 'pot', 100), 'admin', 'invalid')
    world.refused(
      'registerPayment',
      payment('p', people.otherAdmin, 'pot', 100),
      'admin',
      'invalid',
    )
    world.refused(
      'recordExpense',
      expense('e', 'pot', 100, [people.member, people.outsider]),
      'admin',
      'invalid',
    )
    world.refused(
      'recordExpense',
      {
        ...expense('e', 'pot', 100, []),
        split: { method: 'amounts', shares: [{ party: people.member, amount: 60 }] },
      },
      'admin',
      'invalid',
    )
    world.refused(
      'recordExpense',
      expense('e', 'pot', 100, [people.member, people.member]),
      'admin',
      'invalid',
    )
  })

  it('lets a member record their own when the group allows it, never the pot', () => {
    const world = harness()
    world.ok(
      'setLedgerSettings',
      { groupId: group, settings: { recording: 'members', visibility: 'spending' } },
      'admin',
    )
    world.ok('registerPayment', payment('own-pay', people.member, people.dropIn, 500), 'member')
    world.ok(
      'recordExpense',
      expense('own-ball', people.member, 9000, [people.member, people.dropIn, people.guest]),
      'member',
    )
    world.refused('registerPayment', payment('p', people.member, 'pot', 100), 'member', 'forbidden')
    world.refused(
      'registerPayment',
      payment('p', people.dropIn, people.member, 100),
      'member',
      'forbidden',
    )
    world.refused(
      'recordExpense',
      expense('e', 'pot', 100, [people.member, people.dropIn]),
      'member',
      'forbidden',
    )
    world.refused(
      'recordExpense',
      expense('e', people.member, 100, [people.member, 'pot']),
      'member',
      'forbidden',
    )
    /* Members correct what they recorded, never someone else's, never a charge. */
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.refused('reverseEntry', { entryId: 'r', targetId: 'fee' }, 'member', 'forbidden')
    world.refused('reverseEntry', { entryId: 'r', targetId: 'own-pay' }, 'dropIn', 'forbidden')
    world.ok('reverseEntry', { entryId: 'r-own', targetId: 'own-pay' }, 'member')
    /* A guest settles what they owe and records nothing, whatever the settings. */
    world.refused(
      'registerPayment',
      payment('p', people.guest, people.member, 100),
      'guest',
      'forbidden',
    )
  })
})

describe('correcting money', () => {
  it('reverses by appending, once, and a reversal is never reversed', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 3000), 'admin')
    expect(balances(world.ledger()).get(PlayerId.parse(people.member))).toBe(3000)
    const added = appendsOnly(world, () => {
      world.ok('reverseEntry', { entryId: 'undo', targetId: 'fee' }, 'admin')
    })
    expect(added).toMatchObject([{ id: 'undo', kind: 'reversal', reversesId: 'fee' }])
    expect(balances(world.ledger()).size).toBe(0)
    world.refused('reverseEntry', { entryId: 'again', targetId: 'fee' }, 'admin', 'conflict', {
      id: 'gone',
      subject: 'payment',
    })
    world.refused('reverseEntry', { entryId: 'back', targetId: 'undo' }, 'admin', 'conflict', {
      id: 'notNow',
      subject: 'reversal',
    })
  })

  it('edits by appending a replacement, and refuses an edit of a version already replaced', () => {
    const world = harness()
    const among = [people.member, people.dropIn, people.guest]
    world.ok('recordExpense', expense('ball', people.admin, 9000, among), 'admin')
    appendsOnly(world, () => {
      world.ok(
        'recordExpense',
        expense('ball-2', people.admin, 6000, among, { replacesId: 'ball' }),
        'admin',
      )
    })
    expect(balances(world.ledger()).get(PlayerId.parse(people.member))).toBe(2000)
    world.refused(
      'recordExpense',
      expense('ball-3', people.admin, 3000, among, { replacesId: 'ball' }),
      'admin',
      'conflict',
    )
    /* An edit stays what it edits: a payment does not replace an expense. */
    world.refused(
      'registerPayment',
      payment('p', people.member, 'pot', 100, { replacesId: 'ball-2' }),
      'admin',
      'invalid',
    )
    world.ok('registerPayment', payment('pay', people.member, people.admin, 1000), 'admin')
    world.ok(
      'registerPayment',
      payment('pay-2', people.member, people.admin, 1500, { replacesId: 'pay' }),
      'admin',
    )
    world.refused(
      'registerPayment',
      payment('pay-3', people.member, people.admin, 2000, { replacesId: 'pay' }),
      'admin',
      'conflict',
    )
    expect(sumOf(positions(world.ledger()).values())).toBe(0)
  })

  it('marks a fee paid once, in full, and again only once that payment is reversed', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    const settles = { settles: 'fee' }
    world.ok('registerPayment', payment('paid', people.member, 'pot', 2500, settles), 'admin')
    world.refused(
      'registerPayment',
      payment('twice', people.member, 'pot', 2500, settles),
      'admin',
      'conflict',
    )
    world.ok('reverseEntry', { entryId: 'unpaid', targetId: 'paid' }, 'admin')
    world.refused(
      'registerPayment',
      payment('part', people.member, 'pot', 2000, settles),
      'admin',
      'invalid',
    )
    world.refused(
      'registerPayment',
      payment('other-payer', people.dropIn, 'pot', 2500, settles),
      'admin',
      'invalid',
    )
    world.ok('registerPayment', payment('paid-again', people.member, 'pot', 2500, settles), 'admin')
    /* A payment that marks a fee paid is not edited: the fee is unmarked instead. */
    world.refused(
      'registerPayment',
      payment('edit', people.member, 'pot', 2500, { replacesId: 'paid-again' }),
      'admin',
      'invalid',
    )
    /* A reversed fee is not paid. */
    world.ok('addCharge', charge('fee-2', people.member, 2500), 'admin')
    world.ok('reverseEntry', { entryId: 'no-fee', targetId: 'fee-2' }, 'admin')
    world.refused(
      'registerPayment',
      payment('late', people.member, 'pot', 2500, { settles: 'fee-2' }),
      'admin',
      'conflict',
    )
  })

  /*
   * The caixa's commands write their row under the id the caller sends. An
   * id already used, of this group or another, is refused with `conflict`
   * before anything is written (C23.12, found by this suite in C23.9): before
   * that the prototype overwrote the entry, and production's typed store
   * turned the known key into an UPDATE that the ledger's append-only trigger
   * refused, a server error. A resent command id is still acknowledged, as
   * the envelope checks it before any handler runs.
   */
  const taken = { entryId: 'taken' }
  const overwrites: [string, CommandName, object, 'admin' | 'otherAdmin'][] = [
    [
      'a payment',
      'registerPayment',
      { ...payment('x', people.member, 'pot', 100), ...taken },
      'admin',
    ],
    ['a charge', 'addCharge', { ...charge('x', people.dropIn, 100), ...taken }, 'admin'],
    [
      'an expense',
      'recordExpense',
      { ...expense('x', 'pot', 100, [people.member]), ...taken },
      'admin',
    ],
    ['a court split', 'splitCourt', { sessionId: ids.live, ...taken }, 'admin'],
    [
      'the court split of a day that ends',
      'finishSession',
      { sessionId: ids.live, pollId: 'poll', courtEntryId: 'taken' },
      'admin',
    ],
    ['a reversal', 'reverseEntry', { targetId: 'other', ...taken }, 'admin'],
    [
      "another group's payment",
      'registerPayment',
      { ...payment('x', people.otherAdmin, 'pot', 100), groupId: ids.otherGroup, ...taken },
      'otherAdmin',
    ],
  ]
  for (const [what, name, input, as] of overwrites) {
    it(`never lets ${what} write over an entry whose id is taken`, () => {
      const world = harness()
      world.ok('addCharge', charge('taken', people.member, 2500), 'admin')
      world.ok('addCharge', charge('other', people.member, 100), 'admin')
      world.refused(name, input, as, 'conflict', { id: 'alreadySaved' })
      expect(row(world, 'taken')).toMatchObject({ kind: 'charge', groupId: group, amount: 2500 })
    })
  }
})

describe('fees', () => {
  it('charges a month once, only to those billed monthly, and again only after a reversal', () => {
    const world = harness()
    const month = { groupId: group, period: '2026-12' }
    const first = appendsOnly(world, () => {
      world.ok('chargeMonthly', month, 'admin')
      world.ok('chargeMonthly', month, 'admin')
    })
    expect(first).toMatchObject([
      {
        kind: 'charge',
        playerId: people.monthly,
        amount: 12000,
        reason: 'monthly',
        period: '2026-12',
      },
    ])
    const [fee] = first
    if (fee === undefined) throw new Error('No fee')
    world.ok('reverseEntry', { entryId: 'undo', targetId: fee.id }, 'admin')
    const again = appendsOnly(world, () => {
      world.ok('chargeMonthly', month, 'admin')
    })
    expect(again).toMatchObject([{ kind: 'charge', playerId: people.monthly, amount: 12000 }])
  })

  it('charges the day fee to drop-ins who had a place, never the waiting list, once', () => {
    const world = harness()
    /* The seventh to answer waits for a place: marked drop-in, still not charged. */
    world.ok('updatePlayer', { playerId: people.teen, billing: 'dropIn' }, 'admin')
    const charged = appendsOnly(world, () => {
      world.ok('chargeDropIns', { sessionId: ids.live }, 'admin')
      world.ok('chargeDropIns', { sessionId: ids.live }, 'admin')
    })
    expect(charged).toMatchObject([
      {
        kind: 'charge',
        playerId: people.dropIn,
        amount: 2500,
        reason: 'dropIn',
        sessionId: ids.live,
      },
    ])
  })
})

describe('the court split', () => {
  it('is recorded when the day ends, among who was there, monthly and hired parts to the pot', () => {
    const world = harness()
    const added = appendsOnly(world, () => {
      world.ok(
        'finishSession',
        { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' },
        'admin',
      )
    })
    const court = added.find((entry) => entry.id === 'court')
    /*
     * Six had a place; the admin did not come and the seventh waited. Of the
     * five there, the monthly member and the hired keeper are left out: the
     * other three pay a fifth each, and the pot the two fifths left.
     */
    expect(court).toMatchObject({
      kind: 'expense',
      category: 'court',
      paidBy: 'pot',
      amount: 12000,
      sessionId: ids.live,
      recordedBy: people.admin,
      shares: [
        { party: people.member, amount: 2400 },
        { party: people.dropIn, amount: 2400 },
        { party: people.guest, amount: 2400 },
        { party: 'pot', amount: 4800 },
      ],
    })
    if (court?.kind !== 'expense') throw new Error('No court expense')
    expect(sumOf(court.shares.map((share) => share.amount))).toBe(court.amount)
    expect(sumOf(positions(world.ledger()).values())).toBe(0)

    /* Once it stands it is not recorded again, and its price is changed in the caixa. */
    world.refused('splitCourt', { entryId: 'court-2', sessionId: ids.live }, 'admin', 'conflict', {
      id: 'already',
      subject: 'courtSplit',
    })
    world.refused(
      'setSessionCourtCost',
      { sessionId: ids.live, courtCost: 15000 },
      'admin',
      'conflict',
    )
    world.ok('reverseEntry', { entryId: 'undo', targetId: 'court' }, 'admin')
    world.ok('setSessionCourtCost', { sessionId: ids.live, courtCost: 15000 }, 'admin')
    const again = appendsOnly(world, () => {
      world.ok('splitCourt', { entryId: 'court-2', sessionId: ids.live }, 'admin')
    })
    expect(again).toMatchObject([{ id: 'court-2', amount: 15000 }])
    expect(balances(world.ledger()).get(PlayerId.parse(people.member))).toBe(3000)
  })

  it('is refused with nobody there, and records nothing for a free day', () => {
    const world = harness()
    world.ok('splitCourt', { entryId: 'free', sessionId: ids.ahead }, 'admin')
    expect(world.ledger()).toEqual([])
    world.ok('setSessionCourtCost', { sessionId: ids.ahead, courtCost: 5000 }, 'admin')
    world.refused('splitCourt', { entryId: 'none', sessionId: ids.ahead }, 'admin', 'conflict', {
      id: 'notNow',
      subject: 'courtSplit',
    })
  })
})

/*
 * C30.3: a finished day reopens and a cancelled one is put back on the
 * schedule. Finishing wrote the court split and opened the vote; reopening
 * moves no money, and finishing again finds both there.
 */
describe('reopening and reinstating a day', () => {
  function finish(court: string, poll: string) {
    return { sessionId: ids.live, pollId: poll, courtEntryId: court }
  }
  function pollsOf(world: Harness) {
    return world.db.rows('polls').filter((poll) => poll.sessionId === ids.live)
  }

  it('writes no money and no second court split or vote when the day finishes again', () => {
    const world = harness()
    world.ok('finishSession', finish('court', 'poll'), 'admin')
    const added = appendsOnly(world, () => {
      world.ok('reopenSession', { sessionId: ids.live }, 'admin')
      expect(world.db.get('sessions', ids.live)?.status).toBe('live')
      expect(pollsOf(world)).toMatchObject([{ id: 'poll', status: 'open' }])
      world.ok('finishSession', finish('court-2', 'poll-2'), 'admin')
    })
    expect(added).toEqual([])
    expect(world.db.get('sessions', ids.live)?.status).toBe('finished')
    expect(pollsOf(world).map((poll) => poll.id)).toEqual(['poll'])
    expect(world.ledger().map((entry) => entry.id)).toEqual(['court'])
  })

  it('refuses, writing nothing, whoever may not reopen or reinstate, and a day not in that state', () => {
    const world = harness()
    world.ok('finishSession', finish('court', 'poll'), 'admin')
    for (const as of ['member', 'guest', 'outsider', 'otherAdmin'] as const) {
      world.refused('reopenSession', { sessionId: ids.live }, as, 'forbidden')
    }
    world.refused('reopenSession', { sessionId: ids.ahead }, 'admin', 'conflict')
    world.refused('reinstateSession', { sessionId: ids.live }, 'admin', 'conflict')
    world.ok('cancelSession', { sessionId: ids.ahead }, 'admin')
    for (const as of ['member', 'guest', 'outsider', 'otherAdmin'] as const) {
      world.refused('reinstateSession', { sessionId: ids.ahead }, as, 'forbidden')
    }
    world.refused('reopenSession', { sessionId: ids.ahead }, 'admin', 'conflict')
    world.ok('reinstateSession', { sessionId: ids.ahead }, 'admin')
    expect(world.db.get('sessions', ids.ahead)?.status).toBe('scheduled')
    /* Sent again once done, it changes nothing. */
    world.ok('reinstateSession', { sessionId: ids.ahead }, 'admin')
    expect(world.db.get('sessions', ids.ahead)?.status).toBe('scheduled')
  })

  it('applies a resent command id once', () => {
    const world = harness()
    world.ok('finishSession', finish('court', 'poll'), 'admin')
    world.ok('reopenSession', { sessionId: ids.live }, 'admin', 'reopen')
    world.ok('finishSession', finish('court-2', 'poll-2'), 'admin')
    world.ok('reopenSession', { sessionId: ids.live }, 'admin', 'reopen')
    expect(world.db.get('sessions', ids.live)?.status).toBe('finished')
    expect(world.ledger().map((entry) => entry.id)).toEqual(['court'])
  })

  it('keeps the restores out of the public contract, and the opposite actions in it', () => {
    for (const name of [
      'restoreSession',
      'restoreCompetition',
      'restoreGroup',
      'restoreVenue',
      'restoreMember',
      'restoreVenueMedia',
      'restoreMediaNote',
    ] as const) {
      expect(isPublicCommand(name), name).toBe(false)
    }
    for (const name of ['reopenSession', 'reinstateSession', 'restoreMatch'] as const) {
      expect(isPublicCommand(name), name).toBe(true)
    }
  })
})

describe('reading the caixa', () => {
  it('shows each standing what the group lets it see, and nothing to an outsider', () => {
    const world = harness()
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' },
      'admin',
    )
    function read(as: 'admin' | 'member' | 'guest' | 'outsider') {
      return world.query('groupMoney', { groupId: group }, as)
    }

    const admin = read('admin')
    expect(admin).toMatchObject({ status: 200, body: { result: { sees: 'everything' } } })
    expect(JSON.stringify(admin)).toContain('"balances"')

    const member = read('member')
    expect(member).toMatchObject({
      status: 200,
      body: { result: { sees: 'spending', myBalance: 2400, pot: { spent: 12000 } } },
    })
    expect(JSON.stringify(member)).not.toContain('"balances"')

    const guest = read('guest')
    expect(guest).toMatchObject({ status: 200, body: { result: { sees: 'own', myBalance: 2400 } } })
    expect(JSON.stringify(guest)).not.toContain('"pot"')
    expect(JSON.stringify(guest)).not.toContain('"balances"')

    expect(read('outsider')).toMatchObject({ body: { error: { code: 'notFound' } } })
  })
})

/*
 * C25.14: a group keeps its days in its own time zone. The pelada was at
 * 22:00 UTC on 2026-12-10 and the clock reads 23:30 UTC: still the 10th in
 * Sao Paulo, already the 11th in Auckland.
 */
describe("a group's time zone", () => {
  const auckland = 'Pacific/Auckland'

  it('is set by an organizer alone, to a zone that exists, and a refusal writes nothing', () => {
    const world = harness()
    world.refused('setGroupTimeZone', { groupId: group, timeZone: auckland }, 'member', 'forbidden')
    world.refused(
      'setGroupTimeZone',
      { groupId: group, timeZone: auckland },
      'outsider',
      'forbidden',
    )
    world.refused(
      'setGroupTimeZone',
      { groupId: group, timeZone: 'Mars/Olympus' },
      'admin',
      'invalid',
    )
    expect(world.db.get('groups', group)?.timeZone).toBeUndefined()
    world.ok('setGroupTimeZone', { groupId: group, timeZone: auckland }, 'admin')
    expect(world.db.get('groups', group)?.timeZone).toBe(auckland)
  })

  it('keeps a scheduled day at the time it was set for, and a live one at its instant', () => {
    const world = harness()
    /* 19:00 in Sao Paulo (UTC-3); Manaus is UTC-4. */
    world.ok('setGroupTimeZone', { groupId: group, timeZone: 'America/Manaus' }, 'admin')
    expect(world.db.get('sessions', ids.ahead)?.startsAt).toBe('2026-12-17T23:00:00.000Z')
    expect(world.db.get('sessions', ids.live)?.startsAt).toBe('2026-12-10T22:00:00.000Z')
    /* Another group's day is not this group's to move. */
    expect(world.db.get('sessions', ids.otherLive)?.startsAt).toBe('2026-12-10T22:00:00.000Z')
    /* The same zone again moves nothing. */
    world.ok('setGroupTimeZone', { groupId: group, timeZone: 'America/Manaus' }, 'admin')
    expect(world.db.get('sessions', ids.ahead)?.startsAt).toBe('2026-12-17T23:00:00.000Z')
    /* A refusal moves nothing either. */
    const refused = harness()
    refused.refused(
      'setGroupTimeZone',
      { groupId: group, timeZone: 'America/Manaus' },
      'member',
      'forbidden',
    )
    expect(refused.db.get('sessions', ids.ahead)?.startsAt).toBe('2026-12-17T22:00:00.000Z')
  })

  it("dates the court on the pelada's day on the group's clock", () => {
    const southern = harness()
    southern.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' },
      'admin',
    )
    expect(southern.ledger().find((entry) => entry.id === 'court')).toMatchObject({
      date: '2026-12-10',
    })

    const far = harness()
    far.ok('setGroupTimeZone', { groupId: group, timeZone: auckland }, 'admin')
    far.ok('finishSession', { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' }, 'admin')
    expect(far.ledger().find((entry) => entry.id === 'court')).toMatchObject({
      date: '2026-12-11',
    })
  })

  it("cuts the caixa's days on the group's clock unless the asker names one", () => {
    const world = harness()
    world.ok('setGroupTimeZone', { groupId: group, timeZone: auckland }, 'admin')
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' },
      'admin',
    )
    world.ok(
      'registerPayment',
      {
        entryId: 'paid',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 2400,
        method: 'cash',
      },
      'admin',
    )
    const view = { from: '2026-12-11', to: '2026-12-11' }
    /* The court keeps its own date; the payment counts on the day the group's clock showed. */
    expect(world.query('groupMoney', { groupId: group, view }, 'admin')).toMatchObject({
      body: { result: { inView: { entries: 2 } } },
    })
    expect(
      world.query('groupMoney', { groupId: group, view, zone: 'America/Sao_Paulo' }, 'admin'),
    ).toMatchObject({ body: { result: { inView: { entries: 1 } } } })
  })
})

describe('deleting a day or a championship that money still counts on', () => {
  /* What reverses every entry still standing for a day or a championship. */
  function reverseAll(world: Harness, matches: (entry: object) => boolean): void {
    for (const entry of world.ledger().filter(matches)) {
      if (entry.kind === 'reversal') continue
      world.ok('reverseEntry', { entryId: `undo-${entry.id}`, targetId: entry.id }, 'admin')
    }
  }

  it('refuses to delete a day while its charges count, writes nothing, and deletes it once they are reversed', () => {
    const world = harness()
    world.ok('chargeDropIns', { sessionId: ids.live }, 'admin')
    expect(
      world.ledger().some((entry) => 'sessionId' in entry && entry.sessionId === ids.live),
    ).toBe(true)
    world.refused('deleteSession', { sessionId: ids.live }, 'admin', 'conflict', {
      id: 'moneyFirst',
    })
    reverseAll(world, (entry) => 'sessionId' in entry && entry.sessionId === ids.live)
    world.ok('deleteSession', { sessionId: ids.live }, 'admin')
  })

  it('refuses to delete a championship while its fee counts, writes nothing, and deletes it once it is reversed', () => {
    const world = harness()
    const fit = presetFor('knockout', 4, {
      league: 'Liga',
      groups: 'Grupos',
      knockout: 'Mata-mata',
      playoff: 'Play-off',
      final: 'Final',
      swiss: 'Suico',
      doubleElimination: 'Dupla',
    })
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-1',
        name: 'Copa',
        format: 'society',
        groupId: group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({ teamId: `cup-1-${letter}`, name: letter })),
      },
      'admin',
    )
    world.ok(
      'addCharge',
      { ...charge('fee-cup', people.member, 4000), competitionId: 'cup-1' },
      'admin',
    )
    world.refused('deleteCompetition', { competitionId: 'cup-1' }, 'admin', 'conflict', {
      id: 'moneyFirst',
    })
    world.ok('reverseEntry', { entryId: 'undo-fee-cup', targetId: 'fee-cup' }, 'admin')
    world.ok('deleteCompetition', { competitionId: 'cup-1' }, 'admin')
  })
})

/*
 * C27.3: Ana's group had R$ 340 in the kitty before the app; she pays the
 * court's owner, Seu Zé, who is not in the group.
 */
describe('the opening balance and who outside the group was paid', () => {
  function opening(entryId: string, amount: number, more: object = {}) {
    return { entryId, groupId: group, amount, date: '2026-12-01', ...more }
  }
  function pot(world: Harness, as: 'admin' | 'member' = 'admin') {
    const answer = world.query('groupMoney', { groupId: group }, as)
    return answer.status === 200
      ? queries.groupMoney.output.parse(answer.body.result).pot
      : undefined
  }

  it("records the opening as the pot's cash, once per command id, and moves nobody's balance", () => {
    const world = harness()
    const before = positions(world.ledger())
    const cash = pot(world)?.cash ?? 0
    const added = appendsOnly(world, () => {
      world.ok('recordOpening', opening('open', 34000, { note: 'Planilha' }), 'admin', 'same')
      world.ok('recordOpening', opening('open', 99999), 'admin', 'same')
    })
    expect(added).toEqual([
      {
        id: 'open',
        groupId: group,
        at: start,
        recordedBy: people.admin,
        kind: 'opening',
        amount: 34000,
        date: '2026-12-01',
        note: 'Planilha',
        attachments: [],
      },
    ])
    expect(positions(world.ledger())).toEqual(before)
    expect(pot(world)).toMatchObject({ cash: cash + 34000, opening: 34000 })
    /* A member who sees the spending sees the cash it is part of. */
    expect(pot(world, 'member')).toMatchObject({ opening: 34000 })
  })

  it('refuses, writing nothing, an opening from anyone but who manages the caixa', () => {
    const world = harness()
    world.ok(
      'setLedgerSettings',
      { groupId: group, settings: { recording: 'members', visibility: 'everything' } },
      'admin',
    )
    world.refused('recordOpening', opening('o', 100), 'member', 'forbidden')
    world.refused('recordOpening', opening('o', 100), 'guest', 'forbidden')
    world.refused('recordOpening', opening('o', 100), 'outsider', 'forbidden')
    world.refused('recordOpening', opening('o', 100), 'otherAdmin', 'forbidden')
    world.refused('recordOpening', opening('o', 100), null, 'unauthenticated')
    world.ok('recordOpening', opening('open', 34000), 'admin')
    world.refused('reverseEntry', { entryId: 'r', targetId: 'open' }, 'member', 'forbidden')
    world.refused(
      'recordOpening',
      opening('fix', 43000, { replacesId: 'open' }),
      'member',
      'forbidden',
    )
  })

  it('lets one opening stand: a second is refused, a correction replaces it, a reversal makes room', () => {
    const world = harness()
    world.ok('recordOpening', opening('open', 43000), 'admin')
    world.refused('recordOpening', opening('again', 34000), 'admin', 'conflict')
    world.ok('recordOpening', opening('fix', 34000, { replacesId: 'open' }), 'admin')
    expect(pot(world)).toMatchObject({ opening: 34000 })
    /* Correcting a version already corrected is refused: someone changed it meanwhile. */
    world.refused(
      'recordOpening',
      opening('stale', 1000, { replacesId: 'open' }),
      'admin',
      'conflict',
    )
    world.ok('registerPayment', payment('pay', people.member, 'pot', 2400), 'admin')
    world.refused(
      'recordOpening',
      opening('wrong', 1000, { replacesId: 'pay' }),
      'admin',
      'invalid',
    )
    world.refused('recordOpening', opening('zero', 0), 'admin', 'invalid')
    world.ok('reverseEntry', { entryId: 'rev', targetId: 'fix' }, 'admin')
    expect(pot(world)).not.toHaveProperty('opening')
    world.ok('recordOpening', opening('anew', 20000), 'admin')
    expect(pot(world)).toMatchObject({ opening: 20000 })
    /* Nothing was edited: every version is still there as written. */
    expect(row(world, 'open')).toMatchObject({ amount: 43000 })
    expect(row(world, 'fix')).toMatchObject({ amount: 34000, replacesId: 'open' })
  })

  it('names who outside the group was paid, as typed, and keeps them out of every balance', () => {
    const world = harness()
    const before = positions(world.ledger())
    world.ok(
      'recordExpense',
      expense('court', 'pot', 18000, ['pot'], { category: 'court', payee: '  Seu Zé ' }),
      'admin',
    )
    expect(row(world, 'court')).toMatchObject({ payee: 'Seu Zé', paidBy: 'pot' })
    /* Paid and carried by the pot: Seu Zé is no party, so nobody's position moves. */
    expect(positions(world.ledger())).toEqual(before)
    world.refused(
      'recordExpense',
      expense('long', 'pot', 100, ['pot'], { payee: 'x'.repeat(81) }),
      'admin',
      'invalid',
    )
    world.refused(
      'recordExpense',
      expense('blank', 'pot', 100, ['pot'], { payee: '   ' }),
      'admin',
      'invalid',
    )
  })

  it('suggests earlier payees to who may record, never to who may not', () => {
    const world = harness()
    world.ok('recordExpense', expense('a', 'pot', 100, ['pot'], { payee: 'Seu Zé' }), 'admin')
    world.ok('recordExpense', expense('b', 'pot', 100, ['pot'], { payee: 'Juiz Carlos' }), 'admin')
    world.ok('recordExpense', expense('c', 'pot', 100, ['pot'], { payee: 'Seu Zé' }), 'admin')
    const admin = world.query('groupMoney', { groupId: group }, 'admin')
    expect(admin).toMatchObject({ body: { result: { payees: ['Seu Zé', 'Juiz Carlos'] } } })
    /* Recording is the organizers' here: a member is offered no names. */
    expect(JSON.stringify(world.query('groupMoney', { groupId: group }, 'member'))).not.toContain(
      '"payees"',
    )
    world.ok(
      'setLedgerSettings',
      { groupId: group, settings: { recording: 'members', visibility: 'own' } },
      'admin',
    )
    /* Allowed to record, but seeing only their own: none of the pot's expenses, so no names. */
    expect(world.query('groupMoney', { groupId: group }, 'member')).toMatchObject({
      body: { result: { payees: [] } },
    })
  })
})

describe('who a ledger row says recorded it (C27.23)', () => {
  it("records an organizer's Player in the row's group, never their account, in each of two groups", () => {
    /* Bruno is a member of the first group (his Player there is his account's id) and an organizer of the second (a Player of its own). */
    const world = harness({ shared: true })
    const players = world.db.rows('players')
    const there = players.find(
      (row) => row.personId === people.member && row.groupId === ids.otherGroup,
    )
    if (there === undefined) throw new Error('No Player of Bruno in the second group')
    expect(there.id).not.toBe(people.member)
    const other = players.find(
      (row) => row.personId === people.otherAdmin && row.groupId === ids.otherGroup,
    )
    if (other?.standing?.kind !== 'member')
      throw new Error('No organizer Player in the second group')
    /* Iara is billed monthly and Bruno came as a drop-in: each command has someone to charge. */
    world.db.put('players', { ...other, standing: { ...other.standing, billing: 'monthly' } })
    if (there.standing?.kind !== 'member') throw new Error('Bruno stands in the second group')
    world.db.put('players', { ...there, standing: { ...there.standing, billing: 'dropIn' } })
    world.db.put('attendances', {
      id: AttendanceId.parse('a-bruno-other'),
      sessionId: SessionId.parse(ids.otherLive),
      playerId: there.id,
      answer: 'in',
      answeredAt: Instant.parse('2026-12-09T13:00:00.000Z'),
      present: true,
    })
    const before = new Set(world.db.rows('ledger').map((row) => row.id))
    world.ok(
      'addCharge',
      {
        entryId: 'r-charge',
        groupId: ids.otherGroup,
        playerId: other.id,
        amount: 2500,
        reason: 'other',
      },
      'member',
    )
    world.ok('chargeMonthly', { groupId: ids.otherGroup, period: '2026-12' }, 'member')
    world.ok('chargeDropIns', { sessionId: ids.otherLive }, 'member')
    world.ok('splitCourt', { entryId: 'r-court', sessionId: ids.otherLive }, 'member')
    world.ok(
      'recordOpening',
      { entryId: 'r-open', groupId: ids.otherGroup, amount: 1000, date: '2026-12-01' },
      'member',
    )
    const written = world.db.rows('ledger').filter((row) => !before.has(row.id))
    const kinds = new Set(
      written.map((row) => `${row.kind}${row.kind === 'charge' ? `:${row.reason}` : ''}`),
    )
    expect(kinds).toEqual(
      new Set(['charge:other', 'charge:monthly', 'charge:dropIn', 'expense', 'opening']),
    )
    for (const row of written) expect(row.recordedBy, row.id).toBe(there.id)
    /* In the first group, where his account is his Player, the organizer there records as before. */
    world.ok('addCharge', charge('r-first', people.member, 100), 'admin')
    expect(world.db.get('ledger', 'r-first')).toMatchObject({ recordedBy: people.admin })
  })
})

describe("a venue's clock (C30.5)", () => {
  /* Bookings are closed in production; opened here, as the shift is what these rows go through once they open. */
  /** The venue's own hold on Friday evening on Sao Paulo's clock, and the group's booking for the pelada ahead. */
  function book(world: Harness) {
    /* A hold is its managers' to make, and this venue has none yet: the row as it would stand, priced when held. */
    world.db.put('bookings', {
      id: BookingId.parse('friday'),
      venueId: VenueId.parse(ids.venue),
      courtId: CourtId.parse('court-1'),
      startsAt: Instant.parse('2026-12-18T23:00:00.000Z'),
      endsAt: Instant.parse('2026-12-19T00:00:00.000Z'),
      purpose: { kind: 'other', note: 'Maintenance' },
      status: 'confirmed',
      price: Centavos.parse(10000),
      requestedBy: PlayerId.parse(people.admin),
      requestedAt: Instant.parse(start),
    })
    world.ok(
      'requestBooking',
      {
        venueId: ids.venue,
        courtId: 'court-1',
        groupId: ids.group,
        purpose: { kind: 'session', sessionId: ids.ahead },
        spans: [
          {
            bookingId: 'pelada',
            startsAt: '2026-12-17T22:00:00.000Z',
            endsAt: '2026-12-17T23:00:00.000Z',
          },
        ],
      },
      'admin',
    )
  }

  it("keeps the venue's own hold ahead at its day and time and its price; a group's booking and its pelada keep their instant", () => {
    const world = harness({ open: { bookings: true } })
    book(world)
    const price = world.db.get('bookings', 'friday')?.price
    expect(price).toBe(10000)
    const added = appendsOnly(world, () => {
      world.ok(
        'setVenueTimeZone',
        { venueId: ids.venue, changeId: 'zone-change', timeZone: 'America/Manaus' },
        'admin',
      )
    })
    expect(added).toEqual([])
    expect(world.db.get('venues', ids.venue)?.timeZone).toBe('America/Manaus')
    /* 20:00 on the venue's clock still, now Manaus's: an hour later as an instant. */
    expect(world.db.get('bookings', 'friday')).toMatchObject({
      startsAt: '2026-12-19T00:00:00.000Z',
      endsAt: '2026-12-19T01:00:00.000Z',
      price,
    })
    expect(world.db.get('bookings', 'pelada')).toMatchObject({
      startsAt: '2026-12-17T22:00:00.000Z',
      endsAt: '2026-12-17T23:00:00.000Z',
    })
    expect(world.db.get('sessions', ids.ahead)?.startsAt).toBe('2026-12-17T22:00:00.000Z')
  })

  it('refuses, writing nothing, whoever may not edit the venue and a zone the runtime does not know', () => {
    const world = harness({ open: { bookings: true } })
    book(world)
    const input = { venueId: ids.venue, changeId: 'zone-change', timeZone: 'America/Manaus' }
    for (const as of ['member', 'outsider'] as const) {
      world.refused('setVenueTimeZone', input, as, 'forbidden')
    }
    world.refused('setVenueTimeZone', { ...input, timeZone: 'Mars/Olympus' }, 'admin', 'invalid')
  })
})
