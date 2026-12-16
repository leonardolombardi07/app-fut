import { AttachmentId, GroupId, Instant, PlayerId, balances } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { appendsOnly, harness, ids, people, start, type Harness } from './fixture'

/*
 * A player says they paid; an organizer confirms or refuses (architecture.md
 * section 20, "Paid, said and confirmed"). Run as production runs them
 * (`simulatedChecks` off). A claim is not money: while pending, refused or
 * withdrawn it writes no ledger row and moves no balance; confirming writes
 * exactly one payment, the one an organizer would have recorded by hand.
 */

const group = ids.group

function claim(claimId: string, amount: number, more: object = {}) {
  return { claimId, groupId: group, amount, method: 'pix', ...more }
}

function charge(entryId: string, playerId: string, amount: number) {
  return { entryId, groupId: group, playerId, amount, reason: 'other' }
}

function claimRow(world: Harness, id: string) {
  return world.db.get('paymentClaims', id)
}

function balanceOf(world: Harness, playerId: string): number {
  return balances(world.ledger()).get(PlayerId.parse(playerId)) ?? 0
}

/** A file in the group, uploaded by `by`. */
function receipt(world: Harness, id: string, by: string, groupId: string = group) {
  world.db.put('attachments', {
    id: AttachmentId.parse(id),
    groupId: GroupId.parse(groupId),
    name: 'comprovante.pdf',
    contentType: 'application/pdf',
    size: 1000,
    uploadedBy: PlayerId.parse(by),
    at: Instant.parse(start),
  })
}

describe('saying one paid', () => {
  it('records a pending claim by its payer, and nothing in the caixa', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    const before = balanceOf(world, people.member)
    const added = appendsOnly(world, () => {
      world.ok('claimPayment', claim('c1', 2500, { settles: 'fee', note: 'Pix às 21h' }), 'member')
    })
    expect(added).toEqual([])
    expect(balanceOf(world, people.member)).toBe(before)
    expect(claimRow(world, 'c1')).toEqual({
      id: 'c1',
      groupId: group,
      playerId: people.member,
      amount: 2500,
      method: 'pix',
      settles: 'fee',
      note: 'Pix às 21h',
      attachments: [],
      at: start,
      state: 'pending',
    })
  })

  it('lets anyone in the group claim, a guest and an organizer too; nobody outside it', () => {
    const world = harness()
    world.ok('claimPayment', claim('c-guest', 1000, { method: 'cash' }), 'guest')
    world.ok('claimPayment', claim('c-admin', 1000), 'admin')
    world.refused('claimPayment', claim('c-out', 1000), 'outsider', 'forbidden')
    world.refused('claimPayment', claim('c-other', 1000), 'otherAdmin', 'forbidden')
    world.refused('claimPayment', claim('c-anon', 1000), null, 'unauthenticated')
  })

  it("refuses a fee that is not the payer's, not whole, paid, reversed or already claimed", () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.ok('addCharge', charge('fee-paid', people.member, 1000), 'admin')
    world.ok('addCharge', charge('fee-gone', people.member, 1000), 'admin')
    world.ok(
      'registerPayment',
      {
        entryId: 'pay',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 1000,
        settles: 'fee-paid',
      },
      'admin',
    )
    world.ok('reverseEntry', { entryId: 'rev', targetId: 'fee-gone' }, 'admin')
    world.refused('claimPayment', claim('c', 2500, { settles: 'fee' }), 'dropIn', 'invalid')
    world.refused('claimPayment', claim('c', 2000, { settles: 'fee' }), 'member', 'invalid')
    world.refused('claimPayment', claim('c', 1000, { settles: 'fee-paid' }), 'member', 'conflict', {
      id: 'alreadyDone',
      subject: 'payment',
    })
    world.refused('claimPayment', claim('c', 1000, { settles: 'fee-gone' }), 'member', 'conflict', {
      id: 'gone',
      subject: 'payment',
    })
    world.ok('claimPayment', claim('c', 2500, { settles: 'fee' }), 'member')
    world.refused('claimPayment', claim('c2', 2500, { settles: 'fee' }), 'member', 'conflict', {
      id: 'already',
      subject: 'claim',
    })
  })

  it("refuses another group's pelada and a receipt the payer did not upload", () => {
    const world = harness()
    receipt(world, 'mine', people.member)
    receipt(world, 'theirs', people.admin)
    receipt(world, 'elsewhere', people.otherAdmin, ids.otherGroup)
    world.refused(
      'claimPayment',
      claim('c', 100, { sessionId: ids.otherLive }),
      'member',
      'invalid',
    )
    world.refused('claimPayment', claim('c', 100, { attachments: ['theirs'] }), 'member', 'invalid')
    world.refused(
      'claimPayment',
      claim('c', 100, { attachments: ['elsewhere'] }),
      'member',
      'invalid',
    )
    world.ok(
      'claimPayment',
      claim('c', 100, { attachments: ['mine'], sessionId: ids.live }),
      'member',
    )
    expect(claimRow(world, 'c')).toMatchObject({ attachments: ['mine'], sessionId: ids.live })
  })

  it('applies a resent claim once and refuses a taken claim id', () => {
    const world = harness()
    world.ok('claimPayment', claim('c', 1000), 'member', 'same')
    world.ok('claimPayment', claim('c', 9999), 'member', 'same')
    expect(claimRow(world, 'c')).toMatchObject({ amount: 1000 })
    /* Whoever's it is: another player's new command with that id is refused. */
    world.refused('claimPayment', claim('c', 500), 'dropIn', 'conflict', { id: 'alreadySaved' })
    world.refused('claimPayment', claim('c', 500), 'member', 'conflict')
  })
})

describe('confirming', () => {
  it('writes exactly the one payment the claim names, and marks its fee paid', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.ok('claimPayment', claim('c', 2500, { settles: 'fee', sessionId: ids.live }), 'member')
    world.at('2026-12-11T10:00:00.000Z')
    const added = appendsOnly(world, () => {
      world.ok('confirmPaymentClaim', { claimId: 'c', entryId: 'pay-c' }, 'admin')
    })
    expect(added).toEqual([
      {
        id: 'pay-c',
        groupId: group,
        at: '2026-12-11T10:00:00.000Z',
        recordedBy: people.admin,
        kind: 'payment',
        from: people.member,
        to: 'pot',
        amount: 2500,
        method: 'pix',
        settles: 'fee',
        sessionId: ids.live,
        attachments: [],
      },
    ])
    expect(balanceOf(world, people.member)).toBe(0)
    expect(claimRow(world, 'c')).toMatchObject({
      state: 'confirmed',
      decidedBy: people.admin,
      decidedAt: '2026-12-11T10:00:00.000Z',
      entryId: 'pay-c',
    })
  })

  it('is the organizers alone: not the payer, another member, nor another group', () => {
    const world = harness()
    world.ok('claimPayment', claim('c', 1000), 'member')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'member', 'forbidden')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'dropIn', 'forbidden')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'otherAdmin', 'forbidden')
    world.refused('refusePaymentClaim', { claimId: 'c' }, 'member', 'forbidden')
    world.refused('refusePaymentClaim', { claimId: 'c' }, 'otherAdmin', 'forbidden')
    expect(world.ledger()).toEqual([])
  })

  it('confirms once: a second confirmation, a refusal or a withdrawal after it writes nothing', () => {
    const world = harness()
    world.ok('claimPayment', claim('c', 1000), 'member')
    world.ok('confirmPaymentClaim', { claimId: 'c', entryId: 'e1' }, 'admin', 'same')
    /* Resent: acknowledged, applied once. */
    world.ok('confirmPaymentClaim', { claimId: 'c', entryId: 'e1' }, 'admin', 'same')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e2' }, 'admin', 'conflict', {
      id: 'alreadyDone',
      subject: 'claim',
    })
    world.refused('refusePaymentClaim', { claimId: 'c' }, 'admin', 'conflict', {
      id: 'alreadyDone',
      subject: 'claim',
    })
    world.refused('withdrawPaymentClaim', { claimId: 'c' }, 'member', 'conflict', {
      id: 'alreadyDone',
      subject: 'claim',
    })
    expect(world.ledger().map((entry) => entry.id)).toEqual(['e1'])
  })

  it('refuses a taken entry id, writing nothing', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.ok('claimPayment', claim('c', 1000), 'member')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'fee' }, 'admin', 'conflict', {
      id: 'alreadySaved',
    })
    expect(claimRow(world, 'c')).toMatchObject({ state: 'pending' })
  })

  it('refuses to confirm a fee paid or reversed meanwhile; the organizer refuses the claim', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.ok('addCharge', charge('fee-2', people.member, 1000), 'admin')
    world.ok('claimPayment', claim('c', 2500, { settles: 'fee' }), 'member')
    world.ok('claimPayment', claim('c2', 1000, { settles: 'fee-2' }), 'member')
    world.ok(
      'registerPayment',
      {
        entryId: 'cash',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 2500,
        settles: 'fee',
      },
      'admin',
    )
    world.ok('reverseEntry', { entryId: 'rev', targetId: 'fee-2' }, 'admin')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'admin', 'conflict')
    world.refused('confirmPaymentClaim', { claimId: 'c2', entryId: 'e' }, 'admin', 'conflict')
    world.ok('refusePaymentClaim', { claimId: 'c', reason: 'Já estava pago em dinheiro' }, 'admin')
    expect(world.ledger().filter((entry) => entry.kind === 'payment')).toHaveLength(1)
  })
})

describe('refusing and withdrawing', () => {
  it('a refusal writes no ledger row, moves no balance, and tells the payer why', () => {
    const world = harness()
    world.ok('addCharge', charge('fee', people.member, 2500), 'admin')
    world.ok('claimPayment', claim('c', 2500, { settles: 'fee' }), 'member')
    const before = balanceOf(world, people.member)
    const added = appendsOnly(world, () => {
      world.ok('refusePaymentClaim', { claimId: 'c', reason: 'Não caiu na conta' }, 'admin')
    })
    expect(added).toEqual([])
    expect(balanceOf(world, people.member)).toBe(before)
    expect(claimRow(world, 'c')).toMatchObject({
      state: 'refused',
      decidedBy: people.admin,
      reason: 'Não caiu na conta',
    })
    /* Decided once; the fee may be claimed again. */
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'admin', 'conflict')
    world.ok('claimPayment', claim('c-again', 2500, { settles: 'fee' }), 'member')
  })

  it('is taken back by its payer alone, while pending, writing nothing in the caixa', () => {
    const world = harness()
    world.ok('claimPayment', claim('c', 1000), 'member')
    world.refused('withdrawPaymentClaim', { claimId: 'c' }, 'admin', 'forbidden')
    world.refused('withdrawPaymentClaim', { claimId: 'c' }, 'dropIn', 'forbidden')
    const added = appendsOnly(world, () => {
      world.ok('withdrawPaymentClaim', { claimId: 'c' }, 'member')
    })
    expect(added).toEqual([])
    expect(claimRow(world, 'c')).toMatchObject({ state: 'withdrawn', decidedAt: start })
    world.refused('withdrawPaymentClaim', { claimId: 'c' }, 'member', 'conflict')
    world.refused('confirmPaymentClaim', { claimId: 'c', entryId: 'e' }, 'admin', 'conflict')
  })
})

describe('the automatic path stays refused', () => {
  it("still refuses a payer's own Pix recorded as money in production", () => {
    const world = harness()
    world.refused(
      'registerPayment',
      {
        entryId: 'pix',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 2500,
        method: 'pix',
      },
      'member',
      'simulated',
    )
  })
})

describe('the claims a reader is sent', () => {
  function sent(world: Harness, as: Parameters<Harness['query']>[2]) {
    const answer = world.query('groupMoney', { groupId: group }, as)
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    const { claims } = answer.body.result as { claims?: { id: string; state: string }[] }
    return (claims ?? []).map((row) => `${row.id}:${row.state}`)
  }
  function toConfirm(world: Harness, as: Parameters<Harness['query']>[2]) {
    const answer = world.query('myGroups', {}, as)
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    const { groups } = answer.body.result as { groups: { groupId: string; toConfirm?: number }[] }
    return groups.find((row) => row.groupId === group)?.toConfirm
  }

  it('sends every open claim to who manages the caixa, a member only their own and why one was refused', () => {
    const world = harness()
    world.ok('claimPayment', claim('c-member', 2500), 'member')
    world.ok('claimPayment', claim('c-drop-in', 1500), 'dropIn')
    world.ok('claimPayment', claim('c-refused', 1000), 'member')
    world.ok('claimPayment', claim('c-confirmed', 900), 'dropIn')
    world.ok('refusePaymentClaim', { claimId: 'c-refused', reason: 'Não chegou' }, 'admin')
    world.ok('confirmPaymentClaim', { claimId: 'c-confirmed', entryId: 'pay-c' }, 'admin')

    expect(sent(world, 'admin')).toEqual(['c-member:pending', 'c-drop-in:pending'])
    /* Their own pending claim and their own refusal; never the drop-in's. */
    expect(sent(world, 'member')).toEqual(['c-member:pending', 'c-refused:refused'])
    expect(sent(world, 'dropIn')).toEqual(['c-drop-in:pending'])
  })

  it('counts the claims to confirm in the shell only for who decides them', () => {
    const world = harness()
    world.ok('claimPayment', claim('c-1', 2500), 'member')
    world.ok('claimPayment', claim('c-2', 1500), 'dropIn')
    expect(toConfirm(world, 'admin')).toBe(2)
    expect(toConfirm(world, 'member')).toBeUndefined()
    world.ok('withdrawPaymentClaim', { claimId: 'c-1' }, 'member')
    expect(toConfirm(world, 'admin')).toBe(1)
  })
})
