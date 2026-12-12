import { resourceNames, storedPlayerProblem } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db'
import { createSeed } from '../src/seed'
import { membershipsOf } from '../src/standing'
import { appendsOnly, harness, ids, people, type Harness } from './fixture'

/*
 * Person and Player (docs/design/person-player.md), on the world as it is
 * stored from P3d: the member is a Person with a Player in each group. Who
 * someone is moves no money: linking needs both sides, unlinking has its
 * rules, and joining two Players re-points their rows and nothing else.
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

describe('the store from P3d: Players of each group, a Person for each account', () => {
  it('keeps a Person with a Player in each group they are in, each with its standing', () => {
    const world = harness({ shared: true })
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
    /* Every membership lives on its Player: a group's members are its member Players. */
    expect(membershipsOf(world.db).filter((row) => row.groupId === other)).toHaveLength(2)
    expect(world.db.rows('players').flatMap((row) => storedPlayerProblem(row) ?? [])).toEqual([])
    /* A Player holds no account of its own: who has one is their Person's. */
    for (const row of world.db.rows('players')) expect(Object.keys(row)).not.toContain('account')
  })

  it("writes the prototype's own seed the same way: no Player without its group or standing", () => {
    const db = createDb({ seed: () => createSeed(new Date(Date.parse('2026-12-11T12:00:00Z'))) })
    expect(db.rows('players').flatMap((row) => storedPlayerProblem(row) ?? [])).toEqual([])
    for (const row of db.rows('players')) expect(Object.keys(row)).not.toContain('account')
    /* Nina signed in and joined no group: a Person only. */
    expect(db.get('players', 'player-nina')).toBeUndefined()
    expect(db.get('people', 'player-nina')).toBeDefined()
  })

  it('leaves an account with a Person only free to answer a call, as every sign-up from P3b is', () => {
    const world = harness()
    expect(world.db.get('players', people.outsider)).toBeUndefined()
    expect(world.db.get('people', people.outsider)).toBeDefined()
    world.ok(
      'openCall',
      {
        kind: 'session',
        callId: 'call-1',
        groupId: group,
        sessionId: ids.ahead,
        role: 'outfield',
        spots: 1,
        policy: { kind: 'open' },
      },
      'admin',
    )
    world.ok('applyToCall', { callId: 'call-1' }, 'outsider')
  })
})

describe('acting from P3b', () => {
  it('is done by a Person: a guest record of a group founds nothing and claims no membership', () => {
    const world = harness()
    /* The guest is the group's record, never an account: no Person acts as them. */
    expect(world.person('guest')).toBeUndefined()
    world.refused(
      'createGroup',
      {
        groupId: 'g-new',
        membershipId: 'm-new',
        name: 'Nova',
        dropInFee: 2000,
        monthlyFee: 8000,
        slots: [{ id: 'slot-1', weekday: 4, startTime: '21:00', venueId: ids.venue }],
      },
      'guest',
      'forbidden',
    )
  })
})

describe('inviting a Person found through one of their Players', () => {
  it('asks once while pending, under the Person, whichever Player found them', () => {
    const world = harness({ shared: true })
    world.ok(
      'createGroup',
      {
        groupId: 'g-third',
        membershipId: 'm-third',
        name: 'Sabado',
        dropInFee: 2000,
        monthlyFee: 8000,
        slots: [{ id: 'slot-3', weekday: 6, startTime: '09:00', venueId: ids.venue }],
      },
      'otherAdmin',
    )
    /* Found through the member's Player in the group both are in, whose id is not their Person's. */
    function invite(invitationId: string) {
      return {
        invitationId,
        groupId: 'g-third',
        playerId: memberThere,
        membershipId: `m-${invitationId}`,
      }
    }
    world.ok('inviteToGroup', invite('inv-a'), 'otherAdmin')
    expect(world.db.get('groupInvitations', 'inv-a')).toMatchObject({ playerId: people.member })
    world.refused('inviteToGroup', invite('inv-b'), 'otherAdmin', 'conflict')
  })
})

describe('money through a Person in two groups', () => {
  it("is their Player's in each group, with that group's permissions", () => {
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
    walkIn(world, 'abcd0001', 'p-record')
    /* The person alone cannot take a record of the group's. */
    world.refused('linkPlayer', { playerId: 'p-record' }, 'member', 'forbidden')
    /* Nor can an organizer give it away without them. */
    offer(world, 'inv-1', 'p-record')
    world.refused('linkPlayer', { playerId: 'p-record' }, 'admin', 'forbidden')
    expect(world.db.get('players', 'p-record')?.personId).toBeUndefined()
  })

  it('moves no money, and joins the Player they had there with the one offered', () => {
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
    world.refused('unlinkPlayer', { playerId: people.member }, 'member', 'conflict')
    world.refused('unlinkPlayer', { playerId: people.member }, 'admin', 'conflict')
  })
})

describe('joining two Players of a group', () => {
  it("re-points the merged one's money and nothing else", () => {
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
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
    const world = harness({ shared: true })
    world.ok('updatePlayer', { playerId: people.member, role: 'admin' }, 'admin')
    return world
  }

  function tables(world: Harness): Map<string, string> {
    return new Map(resourceNames.map((name) => [name, JSON.stringify(world.db.rows(name))]))
  }

  it('copies only what is ticked, and nothing but the record: no history, money, reviews or ties', () => {
    const world = bothRun()
    world.ok('addCharge', charge('fee-davi', group, people.hired, 2500), 'admin')
    world.ok('updatePlayer', { playerId: people.hired, nickname: 'Paredao' }, 'admin')
    const before = tables(world)
    world.ok('addPlayers', startFrom(other, 'p-new', people.hired, ['firstName']), 'member')
    /* The name, ticked, is Quinta's Davi's; his nickname, not ticked, stays there. */
    const started = world.db.get('players', 'p-new')
    expect(started).toMatchObject({ firstName: 'Davi', groupId: other })
    expect(started?.nickname).toBeUndefined()
    const after = tables(world)
    const changed = resourceNames.filter((name) => before.get(name) !== after.get(name))
    expect(changed).toEqual(['players'])
    expect(world.ledger().some((row) => JSON.stringify(row).includes('p-new'))).toBe(false)
  })

  it('is refused, as if there were no such Player, from a group the actor does not run', () => {
    /* The member runs Domingo and only plays in Quinta. */
    const world = harness({ shared: true })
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
