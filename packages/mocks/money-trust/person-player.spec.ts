import { Membership, Player, resourceNames } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db'
import { planFold } from '../src/fold'
import { createSeed } from '../src/seed'
import { membershipsOf } from '../src/standing'
import { appendsOnly, harness, ids, people, type Harness } from './fixture'

/*
 * Person and Player, P2 (docs/design/person-player.md), on the world after
 * the row upgrade: the member is a Person with a Player in each group. Who
 * someone is moves no money: linking needs both sides, unlinking has its
 * rules, joining two Players re-points their rows and nothing else, and the
 * fold plans before it writes.
 */

const group = ids.group
const other = ids.otherGroup
/** The member's Player in the other group: a derived id, its rows re-pointed. */
const memberThere = `${people.member}~${other}`

function charge(entryId: string, groupId: string, playerId: string, amount: number) {
  return { entryId, groupId, playerId, amount, reason: 'other' }
}

function join(code: string, playerId: string, sessionId: string) {
  return {
    inviteId: code,
    playerId,
    membershipId: `m-${playerId}`,
    attendanceId: `a-${playerId}`,
    firstName: 'Novo',
    goalkeeper: false,
    answer: 'in',
    sessionId,
    phoneConfirmed: false,
  }
}

/** An organizer of `group` offers the member's Person to take `playerId`. */
function offer(world: Harness, invitationId: string, playerId: string) {
  world.ok(
    'inviteToGroup',
    {
      invitationId,
      groupId: group,
      playerId: people.member,
      membershipId: `m-${invitationId}`,
      linkPlayerId: playerId,
    },
    'admin',
  )
}

/** A Player of the group's own, unlinked, as a link brings someone in. */
function walkIn(world: Harness, code: string, playerId: string, sessionId: string = ids.ahead) {
  world.ok('createInvite', { inviteId: code, groupId: group, requires: 'nothing' }, 'admin')
  world.ok('joinByInvite', join(code, playerId, sessionId), null)
}

describe('the row upgrade', () => {
  it('makes a Person of an account holder, with a Player in each group they are in', () => {
    const world = harness({ folded: true })
    expect(world.db.get('people', people.member)).toMatchObject({ firstName: 'Bruno' })
    expect(world.db.get('players', people.member)).toMatchObject({
      groupId: group,
      personId: people.member,
    })
    expect(world.db.get('players', memberThere)).toMatchObject({
      groupId: other,
      personId: people.member,
      standing: { kind: 'member', role: 'admin' },
    })
    /* Every membership now lives on its Player. */
    expect(world.db.rows('memberships')).toEqual([])
    expect(membershipsOf(world.db).filter((row) => row.groupId === other)).toHaveLength(2)
  })

  it('finds nothing to do the second time', () => {
    const world = harness({ folded: true })
    const before = world.snapshot()
    const plan = planFold(world.db)
    expect(plan.problems).toEqual([])
    plan.apply()
    expect(world.snapshot()).toBe(before)
  })

  it('plans before it writes: a world it cannot resolve is refused whole', () => {
    const world = harness()
    /* Someone without an account in both groups: which group's record is whose is a person's call. */
    world.db.put(
      'memberships',
      Membership.parse({
        id: 'm-guest-2',
        groupId: other,
        playerId: people.guest,
        role: 'guest',
        billing: 'unset',
        attributes: {},
        joinedAt: '2026-01-02T12:00:00.000Z',
      }),
    )
    const before = world.snapshot()
    const plan = planFold(world.db)
    expect(plan.problems).not.toEqual([])
    expect(world.snapshot()).toBe(before)
  })

  it('folds again what P1 wrote after a rollback, and moves no money (P3a)', () => {
    const world = harness({ folded: true })
    /* P1 back in production: a new member as a membership row, and a contact edited on an account's own Player. */
    world.db.put(
      'players',
      Player.parse({
        id: 'p-p1',
        firstName: 'Pia',
        account: { kind: 'claimed', identityVerified: false },
        ageBand: 'adult',
      }),
    )
    world.db.put(
      'memberships',
      Membership.parse({
        id: 'm-p1',
        groupId: group,
        playerId: 'p-p1',
        role: 'member',
        billing: 'unset',
        attributes: {},
        joinedAt: '2026-12-12T12:00:00.000Z',
      }),
    )
    const own = world.db.get('players', people.member)
    if (own === undefined) throw new Error('The member has no Player')
    world.db.put(
      'players',
      Player.parse({
        ...own,
        contact: { whatsapp: { value: '5521911112222', audience: 'groups' } },
      }),
    )
    world.ok('addCharge', charge('fee-p1', group, 'p-p1', 2500), 'admin')
    const ledger = JSON.stringify(world.ledger())

    const plan = planFold(world.db)
    expect(plan.problems).toEqual([])
    plan.apply()
    expect(world.db.rows('memberships')).toEqual([])
    expect(world.db.get('players', 'p-p1')).toMatchObject({
      groupId: group,
      personId: 'p-p1',
      standing: { kind: 'member', role: 'member' },
    })
    expect(world.db.get('people', people.member)?.contact).toMatchObject({
      whatsapp: { value: '5521911112222' },
    })
    expect(world.db.get('players', people.member)?.contact).toBeUndefined()
    /* The same rows and amounts: P1's charge still names the Player it was written to. */
    expect(JSON.stringify(world.ledger())).toBe(ledger)
    /* And then nothing is left to fold. */
    const after = world.snapshot()
    planFold(world.db).apply()
    expect(world.snapshot()).toBe(after)
  })

  it("folds the prototype's own seed", () => {
    const db = createDb({ seed: () => createSeed(new Date(Date.parse('2026-12-11T12:00:00Z'))) })
    expect(planFold(db).problems).toEqual([])
  })
})

describe('money through a Person in two groups', () => {
  it("is their Player's in each group, with that group's permissions", () => {
    const world = harness({ folded: true })
    /* An organizer of the other group, a member here. */
    const added = appendsOnly(world, () => {
      world.ok('addCharge', charge('fee-there', other, people.otherAdmin, 900), 'member')
    })
    expect(added).toMatchObject([{ id: 'fee-there', recordedBy: memberThere }])
    world.refused('addCharge', charge('fee-here', group, people.dropIn, 900), 'member', 'forbidden')
  })
})

describe('linking', () => {
  it('needs both sides: the group offers, the person accepts', () => {
    const world = harness({ folded: true })
    walkIn(world, 'abcd0001', 'p-record')
    /* The person alone cannot take a record of the group's. */
    world.refused('linkPlayer', { playerId: 'p-record' }, 'member', 'forbidden')
    /* Nor can an organizer give it away without them. */
    offer(world, 'inv-1', 'p-record')
    world.refused('linkPlayer', { playerId: 'p-record' }, 'admin', 'forbidden')
    expect(world.db.get('players', 'p-record')?.personId).toBeUndefined()
  })

  it('moves no money, and joins the Player they had there with the one offered', () => {
    const world = harness({ folded: true })
    walkIn(world, 'abcd0002', 'p-record')
    world.ok('addCharge', charge('fee-record', group, 'p-record', 2500), 'admin')
    offer(world, 'inv-2', 'p-record')
    function amounts() {
      return world.ledger().map((row) => [row.id, 'amount' in row ? row.amount : 0])
    }
    const before = amounts()
    world.ok('linkPlayer', { playerId: 'p-record' }, 'member')
    /* The same rows and amounts: the charge is still owed, now by the kept Player. */
    expect(amounts()).toEqual(before)
    expect(world.ledger().find((row) => row.id === 'fee-record')).toMatchObject({
      playerId: people.member,
    })
    expect(world.db.get('players', 'p-record')).toBeUndefined()
  })
})

describe('unlinking', () => {
  it("is the person's at any time, an organizer's only within 30 days", () => {
    const world = harness({ folded: true })
    walkIn(world, 'abcd0003', 'p-record')
    /* Someone with no Player here, reached by the code they handed over. */
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'otherAdmin')
    function link(invitationId: string) {
      world.ok(
        'inviteToGroup',
        {
          invitationId,
          groupId: group,
          playerId: people.otherAdmin,
          membershipId: `m-${invitationId}`,
          code: 'ABCD2345',
          linkPlayerId: 'p-record',
        },
        'admin',
      )
      world.ok('linkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    }
    link('inv-3')
    expect(world.db.get('players', 'p-record')?.personId).toBe(people.otherAdmin)
    const ledger = JSON.stringify(world.ledger())
    /* Within 30 days an organizer may undo it; a member may not. */
    world.refused('unlinkPlayer', { playerId: 'p-record' }, 'member', 'forbidden')
    world.ok('unlinkPlayer', { playerId: 'p-record' }, 'admin')
    link('inv-4')
    world.at('2027-01-20T12:00:00.000Z')
    world.refused('unlinkPlayer', { playerId: 'p-record' }, 'admin', 'forbidden')
    world.ok('unlinkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    expect(world.db.get('players', 'p-record')?.personId).toBeUndefined()
    expect(JSON.stringify(world.ledger())).toBe(ledger)
  })

  it("never ends an account's own profile, which shares its Person's id", () => {
    const world = harness({ folded: true })
    world.refused('unlinkPlayer', { playerId: people.member }, 'member', 'conflict')
    world.refused('unlinkPlayer', { playerId: people.member }, 'admin', 'conflict')
  })
})

describe('joining two Players of a group', () => {
  it("re-points the merged one's money and nothing else", () => {
    const world = harness({ folded: true })
    walkIn(world, 'abcd0004', 'p-twice')
    world.ok('addCharge', charge('fee-twice', group, 'p-twice', 2500), 'admin')
    const count = world.ledger().length
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.guest, merge: 'p-twice' },
      'member',
      'forbidden',
    )
    world.ok('mergePlayers', { groupId: group, keep: people.guest, merge: 'p-twice' }, 'admin')
    expect(world.ledger()).toHaveLength(count)
    expect(world.ledger().find((row) => row.id === 'fee-twice')).toMatchObject({
      playerId: people.guest,
      amount: 2500,
    })
    expect(world.db.get('players', 'p-twice')).toBeUndefined()
  })

  it('is refused when both were there on one day, or either is linked', () => {
    const world = harness({ folded: true })
    walkIn(world, 'abcd0005', 'p-same-day', ids.live)
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.guest, merge: 'p-same-day' },
      'admin',
      'conflict',
    )
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.dropIn, merge: people.guest },
      'admin',
      'forbidden',
    )
  })
})

describe('an invite link', () => {
  it('never makes a second Player for a Person already in the group', () => {
    const world = harness({ folded: true })
    world.ok('createInvite', { inviteId: 'abcd0006', groupId: group, requires: 'nothing' }, 'admin')
    const players = world.db.rows('players').length
    world.ok('joinByInvite', join('abcd0006', 'p-again', ids.ahead), 'member')
    expect(world.db.rows('players')).toHaveLength(players)
    expect(
      world.db
        .rows('attendances')
        .filter((row) => row.sessionId === ids.ahead && row.playerId === people.member),
    ).toHaveLength(1)
  })
})

describe("starting a Player from another group's (decision 6)", () => {
  /** A new Player of `groupId`, started from `from`, the parts in `take` copied. */
  function startFrom(groupId: string, playerId: string, from: string, take: string[]) {
    return {
      groupId,
      players: [
        {
          playerId,
          membershipId: `m-${playerId}`,
          firstName: 'Novo',
          from: { playerId: from, take },
        },
      ],
    }
  }

  /** The member, an organizer of the other group, made an organizer here too. */
  function bothRun(): Harness {
    const world = harness({ folded: true })
    world.ok(
      'updateMember',
      { membershipId: `m-${people.member}-${group}`, role: 'admin' },
      'admin',
    )
    return world
  }

  function tables(world: Harness): Map<string, string> {
    return new Map(resourceNames.map((name) => [name, JSON.stringify(world.db.rows(name))]))
  }

  it('copies only what is ticked, and nothing but the record: no history, money, reviews or ties', () => {
    const world = bothRun()
    world.ok('addCharge', charge('fee-davi', group, people.hired, 2500), 'admin')
    world.ok(
      'updateMember',
      { membershipId: `m-${people.hired}-${group}`, nickname: 'Paredao' },
      'admin',
    )
    const before = tables(world)
    world.ok('addPlayers', startFrom(other, 'p-new', people.hired, ['firstName']), 'member')
    /* The name, ticked, is Quinta's Davi's; his nickname, not ticked, stays there. */
    const started = world.db.get('players', 'p-new')
    expect(started).toMatchObject({ firstName: 'Davi', groupId: other })
    expect(started?.nickname).toBeUndefined()
    const after = tables(world)
    const changed = resourceNames.filter((name) => before.get(name) !== after.get(name))
    expect(changed.every((name) => name === 'players' || name === 'memberships')).toBe(true)
    expect(world.ledger().some((row) => JSON.stringify(row).includes('p-new'))).toBe(false)
  })

  it('is refused, as if there were no such Player, from a group the actor does not run', () => {
    /* The member runs Domingo and only plays in Quinta. */
    const world = harness({ folded: true })
    world.refused(
      'addPlayers',
      startFrom(other, 'p-new', people.dropIn, ['firstName']),
      'member',
      'notFound',
    )
    /* Quinta's organizer, who does not run Domingo, may not copy its Iara. */
    world.refused(
      'addPlayers',
      startFrom(group, 'p-new', people.otherAdmin, ['firstName']),
      'admin',
      'notFound',
    )
  })

  it('is refused from the same group: that is the add sheet\'s own "start from"', () => {
    const world = bothRun()
    world.refused(
      'addPlayers',
      startFrom(group, 'p-new', people.dropIn, ['firstName']),
      'member',
      'invalid',
    )
  })
})
