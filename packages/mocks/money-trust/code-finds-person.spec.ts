import { codeIn } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { harness, ids, people, type Harness, type Person } from './fixture'

/*
 * A code finds a person (C27.16, docs/architecture.md section 6):
 * an organizer types the code someone handed over and is shown that person's
 * card, whatever Players they have, and none; the card is what recognises
 * them and nothing else; a code that finds nobody answers alike whatever the
 * reason; and the invitation it leads to is kept under the Person.
 */

const group = ids.group
const other = ids.otherGroup

type Card = {
  playerId: string
  personId?: string
  firstName: string
  account: string
  reach: string
  groupsInCommon: string[]
}

function found(world: Harness, text: string, as: Person, groupId: string = group): Card[] {
  const answer = world.query('findPeople', { groupId, text }, as)
  expect(answer.status, `findPeople "${text}" as ${as}`).toBe(200)
  const body = answer.body as { result: { people: Card[] } }
  return body.result.people
}

function invite(invitationId: string, personId: string, code?: string) {
  return {
    invitationId,
    groupId: group,
    personId,
    membershipId: `m-${invitationId}`,
    ...(code === undefined ? {} : { code }),
  }
}

/** The outsider (a Person, no Player anywhere) joins the other group by its organizer's invitation. */
function joinOther(world: Harness) {
  const code = world.newCode('outsider')
  world.ok(
    'inviteToGroup',
    {
      invitationId: 'inv-other',
      groupId: other,
      personId: people.outsider,
      membershipId: 'm-outsider-other',
      code,
    },
    'otherAdmin',
  )
  world.ok('answerGroupInvitation', { invitationId: 'inv-other', accept: true }, 'outsider')
  return code
}

/** "ABCD-2345": how a person reads their code out, with its hyphen and in lower case. */
function spoken(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase()
}

/** The admin founds a third group, where nobody else is yet. */
function thirdGroup(world: Harness) {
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
    'admin',
  )
}

describe('a code finds a person', () => {
  it('still searches the names when eight letters read as a code too', () => {
    const world = harness()
    thirdGroup(world)
    world.ok('updatePerson', { nickname: 'Fernanda' }, 'member')
    expect(codeIn('Fernanda')).toBeDefined()
    expect(found(world, 'Fernanda', 'admin', 'g-third')).toMatchObject([
      { personId: people.member, reach: 'groups' },
    ])
  })

  it('finds a Person with no Player: one card, by the code, nothing but what recognises them', () => {
    const world = harness()
    expect(world.db.rows('players').some((row) => row.personId === people.outsider)).toBe(false)
    const code = world.newCode('outsider')
    const cards = found(world, spoken(code), 'admin')
    expect(cards).toEqual([
      {
        playerId: people.outsider,
        personId: people.outsider,
        firstName: 'Hugo',
        ageBand: 'adult',
        account: 'claimed',
        reach: 'code',
        groupsInCommon: [],
      },
    ])
  })

  it('finds someone whose Players were all made after the split', () => {
    const world = harness()
    const code = joinOther(world)
    const made = world.db.rows('players').filter((row) => row.personId === people.outsider)
    expect(made).toHaveLength(1)
    expect(made[0]?.id).not.toBe(people.outsider)
    expect(found(world, code, 'admin')).toMatchObject([
      { playerId: people.outsider, personId: people.outsider, reach: 'code', groupsInCommon: [] },
    ])
  })

  it('gives one card per Person, by a name and by a code, whatever Players they have', () => {
    const world = harness({ shared: true })
    /* The admin founds a third group and joins the other: the member shares both with them. */
    thirdGroup(world)
    const adminCode = world.newCode('admin')
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-admin',
        groupId: other,
        personId: people.admin,
        membershipId: 'm-admin-other',
        code: adminCode,
      },
      'otherAdmin',
    )
    world.ok('answerGroupInvitation', { invitationId: 'inv-admin', accept: true }, 'admin')
    for (const text of ['Bruno', world.newCode('member')]) {
      const cards = found(world, text, 'admin', 'g-third')
      expect(cards, text).toHaveLength(1)
      expect(cards[0], text).toMatchObject({ personId: people.member, reach: 'groups' })
      expect([...(cards[0]?.groupsInCommon ?? [])].sort(), text).toEqual([group, other].sort())
    }
  })

  it('answers alike a code nobody holds, a replaced one, and the asker or a member of the group', () => {
    const world = harness()
    const replaced = world.newCode('outsider')
    const held = world.newCode('outsider')
    expect(held).not.toBe(replaced)
    expect(found(world, replaced, 'admin')).toEqual([])
    expect(found(world, 'QQQQ2345', 'admin')).toEqual([])
    /* Someone already in the group, and the asker themself, are not someone to bring in. */
    expect(found(world, world.newCode('member'), 'admin')).toEqual([])
    expect(found(world, world.newCode('admin'), 'admin')).toEqual([])
    /*
     * Someone the rule may not let be found reads the same: `reachOf` refuses a
     * minor before it reads a code, and the search asks nothing else. Nobody is
     * a minor while age is ignored (C24.2).
     */
    expect(found(world, held, 'admin')).toHaveLength(1)
  })

  it('lets only an organizer of the group search', () => {
    const world = harness()
    const text = world.newCode('outsider')
    const refusals = { member: 'forbidden', outsider: 'notFound', otherAdmin: 'notFound' } as const
    for (const [as, code] of Object.entries(refusals)) {
      const answer = world.query('findPeople', { groupId: group, text }, as as Person)
      expect(answer, as).toMatchObject({ body: { error: { code } } })
    }
  })
})

describe('inviting someone found by their code', () => {
  it('keeps one pending invitation under the Person; another, or a wrong code, writes nothing', () => {
    const world = harness()
    const code = world.newCode('outsider')
    world.ok('inviteToGroup', invite('inv-1', people.outsider, code), 'admin')
    expect(world.db.get('groupInvitations', 'inv-1')).toMatchObject({
      playerId: people.outsider,
      personId: people.outsider,
      status: 'pending',
    })
    world.refused('inviteToGroup', invite('inv-2', people.outsider, code), 'admin', 'conflict')
    world.ok('withdrawGroupInvitation', { invitationId: 'inv-1' }, 'admin')
    world.refused('inviteToGroup', invite('inv-3', people.outsider), 'admin', 'notFound')
    world.newCode('outsider')
    world.refused('inviteToGroup', invite('inv-4', people.outsider, code), 'admin', 'notFound')
  })

  it('makes them a member Player on yes; a no blocks another invitation for 30 days', () => {
    const world = harness()
    world.ok('inviteToGroup', invite('inv-1', people.outsider, world.newCode('outsider')), 'admin')
    world.ok('answerGroupInvitation', { invitationId: 'inv-1', accept: true }, 'outsider')
    expect(
      world.db
        .rows('players')
        .filter((row) => row.personId === people.outsider && row.groupId === group),
    ).toMatchObject([{ standing: { kind: 'member', role: 'member' } }])

    const declined = harness()
    const code = declined.newCode('outsider')
    declined.ok('inviteToGroup', invite('inv-1', people.outsider, code), 'admin')
    declined.ok('answerGroupInvitation', { invitationId: 'inv-1', accept: false }, 'outsider')
    declined.refused('inviteToGroup', invite('inv-2', people.outsider, code), 'admin', 'conflict', {
      id: 'declinedRecently',
    })
    declined.at('2027-01-10T23:31:00.000Z')
    declined.ok('inviteToGroup', invite('inv-3', people.outsider, code), 'admin')
  })

  it('runs once for a command id sent again', () => {
    const world = harness()
    const code = world.newCode('outsider')
    world.ok('inviteToGroup', invite('inv-1', people.outsider, code), 'admin', 'same-id')
    const after = world.snapshot()
    world.ok('inviteToGroup', invite('inv-1', people.outsider, code), 'admin', 'same-id')
    expect(world.snapshot()).toBe(after)
  })
})

describe('a code the server mints (C27.16, choice 2)', () => {
  it('is never the one sent, a new one ends the old, and two people never hold the same', () => {
    const world = harness()
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'outsider')
    const first = world.person('outsider')?.code
    expect(first).toBeDefined()
    expect(first).not.toBe('ABCD2345')
    const second = world.newCode('outsider')
    expect(second).not.toBe(first)
    /* Asking for the code someone else holds gets a code of one's own all the same. */
    world.ok('setPersonCode', { code: second }, 'admin')
    const admin = world.person('admin')?.code
    expect(admin).toBeDefined()
    expect(admin).not.toBe(second)
    const held = new Set<string>()
    for (const who of ['admin', 'member', 'outsider', 'otherAdmin'] as const) {
      held.add(world.newCode(who))
    }
    expect(held.size).toBe(4)
    /* Never eight letters, which could be a name. */
    for (let index = 0; index < 40; index++) expect(world.newCode('outsider')).toMatch(/\d/)
  })

  it('takes the code away when asked for none, and a resent command id mints nothing new', () => {
    const world = harness()
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'outsider', 'mint-once')
    const minted = world.person('outsider')?.code
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'outsider', 'mint-once')
    expect(world.person('outsider')?.code).toBe(minted)
    world.ok('setPersonCode', { code: null }, 'outsider')
    expect(world.person('outsider')).not.toHaveProperty('code')
  })
  /*
   * A restore sends the log again (docs/operations.md, "Restoring"): what it
   * reproduces is what was recorded. Before this release the device chose the
   * code and the command took no id; since, the API mints it from the ids
   * it took, which the log keeps.
   */
  it('a replay keeps the code a command logged before minting set, and mints the same one from a newer log', () => {
    const old = harness()
    const before = old.replay('setPersonCode', { code: 'ABCD2345' }, 'outsider', [])
    expect(before.response).toEqual({ status: 204 })
    expect(before.ids, 'a command logged with no ids asks for none: no idMismatch').toBe(0)
    expect(old.person('outsider')?.code).toBe('ABCD2345')

    const live = harness()
    live.ok('setPersonCode', { code: 'ABCD2345' }, 'outsider')
    const logged = live.idsTaken()
    const code = live.person('outsider')?.code
    expect(logged.length).toBeGreaterThan(0)
    const restored = harness()
    const after = restored.replay('setPersonCode', { code: 'ABCD2345' }, 'outsider', logged)
    expect(after.response).toEqual({ status: 204 })
    expect(after.ids).toBe(logged.length)
    expect(restored.person('outsider')?.code).toBe(code)

    /* Live, the old shape is minted like any other: nobody chooses a code. */
    live.ok('setPersonCode', { code: 'ABCD2345' }, 'member')
    expect(live.person('member')?.code).not.toBe('ABCD2345')
  })
})
