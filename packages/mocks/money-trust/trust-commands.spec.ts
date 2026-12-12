import {
  Attendance,
  InviteId,
  OpenCall,
  Player,
  Poll,
  SessionId,
  UploadDeclaration,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { membershipsOf } from '../src/standing'
import { harness, ids, people, start, type Harness, type Person } from './fixture'

/*
 * Trust, run through the real handlers: what only a provider can check is
 * refused where checks are not simulated (production, C23.6) and passes only
 * in the prototype; who may claim a profile; invite links; the entry policy
 * and its logged overrides; ties for organizers only; age, which is ignored
 * (C24.2): someone recorded as a minor is asked and shown what an adult is;
 * and a public page, which names people but is no way to reach them.
 */

const group = ids.group

describe('checks only a provider can make', () => {
  it('refuses identity verification in production, writing nothing', () => {
    const world = harness()
    world.refused('verifyIdentity', { playerId: people.member }, 'member', 'simulated')
    world.refused('verifyIdentity', { playerId: people.member }, 'admin', 'forbidden')
    expect(world.person('member')?.identityVerified).toBe(false)
  })

  it('lets the prototype pretend to verify, and only the person themself', () => {
    const world = harness({ simulatedChecks: true })
    world.refused('verifyIdentity', { playerId: people.member }, 'admin', 'forbidden')
    const players = JSON.stringify(world.db.rows('players'))
    world.ok('verifyIdentity', { playerId: people.member }, 'member')
    /* Who someone is, verified or not, is their Person's alone (P3c): no Player row is written. */
    expect(world.person('member')?.identityVerified).toBe(true)
    expect(JSON.stringify(world.db.rows('players'))).toBe(players)
  })

  it("refuses a payer's word for their own Pix in production; an organizer records it", () => {
    const world = harness()
    const ownPix = {
      entryId: 'pix',
      groupId: group,
      from: people.member,
      to: 'pot',
      amount: 2500,
      method: 'pix',
    }
    world.refused('registerPayment', ownPix, 'member', 'simulated')
    world.refused('registerPayment', { ...ownPix, from: people.guest }, 'guest', 'simulated')
    /* Not their own Pix to the pot at all: plainly not theirs to record. */
    world.refused('registerPayment', { ...ownPix, method: 'cash' }, 'member', 'forbidden')
    world.refused('registerPayment', { ...ownPix, from: people.dropIn }, 'member', 'forbidden')
    world.ok('registerPayment', ownPix, 'admin')
    expect(world.ledger()).toMatchObject([{ id: 'pix', recordedBy: people.admin }])
  })

  it("takes a payer's own Pix in the prototype only, recorded as theirs", () => {
    const world = harness({ simulatedChecks: true })
    world.ok(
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
    )
    expect(world.ledger()).toMatchObject([
      { id: 'pix', from: people.member, recordedBy: people.member },
    ])
    world.refused(
      'registerPayment',
      {
        entryId: 'cash',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 2500,
        method: 'cash',
      },
      'member',
      'forbidden',
    )
  })
})

describe('invite links', () => {
  function join(code: string, playerId: string, more: object = {}) {
    return {
      inviteId: code,
      playerId,
      membershipId: `m-${playerId}`,
      attendanceId: `a-${playerId}`,
      firstName: 'Novo',
      goalkeeper: false,
      answer: 'in',
      sessionId: ids.ahead,
      phoneConfirmed: false,
      ...more,
    }
  }

  it('are made by organizers only', () => {
    const world = harness()
    world.refused(
      'createInvite',
      { inviteId: 'abcd0001', groupId: group, requires: 'nothing' },
      'member',
      'forbidden',
    )
    world.refused(
      'createInvite',
      { inviteId: 'abcd0001', groupId: group, requires: 'nothing' },
      'otherAdmin',
      'forbidden',
    )
    world.ok('createInvite', { inviteId: 'abcd0001', groupId: group, requires: 'nothing' }, 'admin')
    /* A code is never taken over, by this group or another. */
    world.refused(
      'createInvite',
      { inviteId: 'abcd0001', groupId: ids.otherGroup, requires: 'nothing' },
      'otherAdmin',
      'conflict',
    )
  })

  /* A code is short, so a clash is possible: the caller's spares redraw it (C24.4). */
  it("take the first free code of the caller's spares when theirs is taken", () => {
    const world = harness()
    world.ok('createInvite', { inviteId: 'abcd0001', groupId: group, requires: 'nothing' }, 'admin')
    world.ok(
      'createInvite',
      { inviteId: 'abcd0002', groupId: ids.otherGroup, requires: 'nothing' },
      'otherAdmin',
    )
    const clash = {
      inviteId: 'abcd0001',
      spares: ['abcd0002', 'abcd0003', 'abcd0004'],
      groupId: ids.otherGroup,
      requires: 'nothing',
    }
    world.ok('createInvite', clash, 'otherAdmin', 'clash-1')
    /* The taken ones are untouched, the first free spare is the new invite. */
    expect(world.db.get('invites', 'abcd0001')?.groupId).toBe(group)
    expect(world.db.get('invites', 'abcd0003')).toMatchObject({
      groupId: ids.otherGroup,
      createdBy: people.otherAdmin,
      uses: 0,
    })
    expect(world.db.get('invites', 'abcd0004')).toBeUndefined()
    /* Sent again under its command id, it makes nothing more. */
    const before = world.snapshot()
    world.ok('createInvite', clash, 'otherAdmin', 'clash-1')
    expect(world.snapshot()).toBe(before)

    /* Every code taken, or none to spare (the previous web app's shape): refused. */
    world.refused(
      'createInvite',
      {
        inviteId: 'abcd0001',
        spares: ['abcd0002', 'abcd0003'],
        groupId: group,
        requires: 'nothing',
      },
      'admin',
      'conflict',
    )
    world.refused(
      'createInvite',
      { inviteId: 'abcd0001', groupId: group, requires: 'nothing' },
      'admin',
      'conflict',
    )
    world.refused(
      'createInvite',
      {
        inviteId: 'abcd0001',
        spares: Array.from({ length: 8 }, (_, index) => `abcd010${String(index)}`),
        groupId: group,
        requires: 'nothing',
      },
      'admin',
      'invalid',
    )
  })

  it('make a member with nothing to pay, and close when they expire or are revoked', () => {
    const world = harness()
    world.ok('createInvite', { inviteId: 'abcd0001', groupId: group, requires: 'nothing' }, 'admin')
    world.ok('joinByInvite', join('abcd0001', 'p-new'), null)
    /* From P2 a newcomer is a Player of the group's that holds its membership. */
    expect(membershipsOf(world.db).find((row) => row.id === 'm-p-new')).toMatchObject({
      groupId: group,
      role: 'member',
      billing: 'unset',
    })
    /* A group's own record: nobody stands behind it. */
    expect(world.db.get('players', 'p-new')?.personId).toBeUndefined()
    /* Its ids are the caller's: one already used is refused, not written over. */
    world.refused('joinByInvite', join('abcd0001', people.member), null, 'conflict')

    world.at('2026-12-17T23:30:00.000Z')
    world.refused('joinByInvite', join('abcd0001', 'p-late'), null, 'conflict')

    const fresh = harness()
    fresh.ok('createInvite', { inviteId: 'abcd0002', groupId: group, requires: 'nothing' }, 'admin')
    fresh.ok('revokeInvite', { inviteId: 'abcd0002' }, 'admin')
    fresh.refused('joinByInvite', join('abcd0002', 'p-new'), null, 'conflict')
  })

  /* An attendance decides who pays the court and who may review whom (C24.9). */
  it("answer only for a session of the invite's own group", () => {
    const world = harness()
    world.refused(
      'createInvite',
      { inviteId: 'abcd0005', groupId: group, sessionId: ids.otherLive, requires: 'nothing' },
      'admin',
      'invalid',
    )
    world.refused(
      'createInvite',
      { inviteId: 'abcd0005', groupId: group, sessionId: 'session-none', requires: 'nothing' },
      'admin',
      'notFound',
    )
    world.ok('createInvite', { inviteId: 'abcd0005', groupId: group, requires: 'nothing' }, 'admin')
    world.refused(
      'joinByInvite',
      join('abcd0005', 'p-new', { sessionId: ids.otherLive }),
      null,
      'invalid',
    )
    world.refused(
      'joinByInvite',
      join('abcd0005', 'p-new', { sessionId: 'session-none' }),
      null,
      'notFound',
    )
    world.ok('joinByInvite', join('abcd0005', 'p-new'), null)
    expect(world.db.get('attendances', 'a-p-new')?.sessionId).toBe(ids.ahead)

    /* An invite stored before this was checked may name another group's session. */
    const stored = world.db.get('invites', 'abcd0005')
    if (stored === undefined) throw new Error('no invite')
    world.db.put('invites', {
      ...stored,
      id: InviteId.parse('abcd0006'),
      sessionId: SessionId.parse(ids.otherLive),
    })
    world.db.commit()
    world.refused(
      'joinByInvite',
      join('abcd0006', 'p-other', { sessionId: undefined }),
      null,
      'invalid',
    )
  })

  /* C24.3: who is going is a minimal card to anyone signed in, and only while the link is open. */
  it('show who is going as minimal cards while open; once closed, only who takes part learns the pelada', () => {
    const world = harness()
    world.ok(
      'createInvite',
      { inviteId: 'abcd0007', groupId: group, sessionId: ids.live, requires: 'nothing' },
      'admin',
    )
    expect(world.query('invite', { inviteId: 'abcd0007' }, null)).toMatchObject({
      body: { error: { code: 'unauthenticated' } },
    })
    /* Someone in no group of ours: names alone, in roster order, no ids, no account, no age. */
    const open = world.query('invite', { inviteId: 'abcd0007' }, 'outsider')
    expect(open).toMatchObject({ status: 200, body: { result: { state: 'open' } } })
    const going = ['Bruno', 'Caio', 'Davi', 'Edu', 'Fabio', 'Ada']
    expect(open).toMatchObject({
      body: {
        result: {
          session: { going, goingCards: going.map((firstName) => ({ firstName })) },
        },
      },
    })
    /* Exactly the card: nothing else rides along. */
    const result: unknown = 'result' in open.body ? open.body.result : undefined
    expect(result).toHaveProperty(
      ['session', 'goingCards'],
      going.map((firstName) => ({ firstName })),
    )

    world.ok('revokeInvite', { inviteId: 'abcd0007' }, 'admin')
    /* Closed: the state alone to a stranger; the pelada to a member and to who answered for it. */
    const stranger = world.query('invite', { inviteId: 'abcd0007' }, 'outsider')
    expect('result' in stranger.body ? stranger.body.result : undefined).toEqual({
      state: 'expired',
    })
    for (const as of ['member', 'guest'] as const) {
      const closed = world.query('invite', { inviteId: 'abcd0007' }, as)
      expect('result' in closed.body ? closed.body.result : undefined).toEqual({
        state: 'expired',
        sessionId: ids.live,
      })
    }
    /* The other group's organizer takes no part in it. */
    const other = world.query('invite', { inviteId: 'abcd0007' }, 'otherAdmin')
    expect('result' in other.body ? other.body.result : undefined).toEqual({ state: 'expired' })
  })

  it('that ask for a phone take a signed-in account in production, never the word of the page', () => {
    const world = harness()
    world.ok('createInvite', { inviteId: 'abcd0003', groupId: group, requires: 'phone' }, 'admin')
    world.refused(
      'joinByInvite',
      join('abcd0003', 'p-new', { phoneConfirmed: true }),
      null,
      'unauthenticated',
    )
    world.ok('joinByInvite', join('abcd0003', 'p-new', { phoneConfirmed: true }), 'outsider')
    /*
     * They join as themself, their Player linked to their Person: the page's
     * word that a phone was confirmed marks nothing, no code was ever sent.
     */
    expect(world.db.get('players', 'p-new')).toMatchObject({ personId: people.outsider })
    expect(world.person('outsider')?.identityVerified).toBe(false)
  })

  it('that ask for a phone pass in the prototype only once its code step is done', () => {
    const world = harness({ simulatedChecks: true })
    world.ok('createInvite', { inviteId: 'abcd0004', groupId: group, requires: 'phone' }, 'admin')
    world.refused('joinByInvite', join('abcd0004', 'p-new'), null, 'forbidden')
    world.ok('joinByInvite', join('abcd0004', 'p-new', { phoneConfirmed: true }), null)
    /* A confirmed phone is no account: the Player is the group's own, linked to no Person. */
    expect(world.db.get('players', 'p-new')?.personId).toBeUndefined()
  })
})

describe('claiming a profile', () => {
  it('is for the person themself, and never undoes what a claimed account has', () => {
    const world = harness({ simulatedChecks: true })
    world.refused('claimProfile', { playerId: people.guest }, 'member', 'forbidden')
    world.ok('claimProfile', { playerId: people.guest }, 'guest')
    expect(world.player('guest')?.personId).toBe(people.guest)
    expect(world.person('guest')?.identityVerified).toBe(false)
    world.ok('verifyIdentity', { playerId: people.guest }, 'guest')
    world.ok('claimProfile', { playerId: people.guest }, 'guest')
    expect(world.person('guest')?.identityVerified).toBe(true)
  })
})

describe('the entry policy', () => {
  const identity = { kind: 'signal', signal: 'identity' }

  it('binds a guest, lets an organizer override it, and logs the override', () => {
    const world = harness()
    world.refused('setEntryPolicy', { groupId: group, policy: identity }, 'member', 'forbidden')
    world.ok('setEntryPolicy', { groupId: group, policy: identity }, 'admin')
    const answer = {
      attendanceId: 'a-guest',
      sessionId: ids.ahead,
      playerId: people.guest,
      answer: 'in',
    }
    world.refused('answerSession', answer, 'guest', 'forbidden')
    /* Members answer only to the debt rule. */
    world.ok(
      'answerSession',
      { attendanceId: 'a-member', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect(world.db.rows('overrides')).toEqual([])
    world.ok('answerSession', answer, 'admin')
    expect(world.db.rows('overrides')).toMatchObject([
      {
        groupId: group,
        sessionId: ids.ahead,
        playerId: people.guest,
        by: people.admin,
        unmet: ['signal'],
      },
    ])
  })

  it('reads who is verified from their Person alone: a Player nobody stands behind is not (P3c)', () => {
    const world = harness({ simulatedChecks: true })
    world.ok('setEntryPolicy', { groupId: group, policy: identity }, 'admin')
    const answer = {
      attendanceId: 'a-guest',
      sessionId: ids.ahead,
      playerId: people.guest,
      answer: 'in',
    }
    /* A guest: no Person, nobody verified. */
    world.refused('answerSession', answer, 'guest', 'forbidden')
    /* Claimed, the Person is not verified yet: still out. */
    world.ok('claimProfile', { playerId: people.guest }, 'guest')
    world.refused('answerSession', answer, 'guest', 'forbidden')
    world.ok('verifyIdentity', { playerId: people.guest }, 'guest')
    world.ok('answerSession', answer, 'guest')
    expect(world.db.rows('overrides')).toEqual([])
  })

  it('keeps a member who owes the group out while the policy asks for no debt', () => {
    const world = harness()
    world.ok('setEntryPolicy', { groupId: group, policy: { kind: 'noDebt' } }, 'admin')
    world.ok(
      'addCharge',
      { entryId: 'fee', groupId: group, playerId: people.member, amount: 2500, reason: 'other' },
      'admin',
    )
    const answer = {
      attendanceId: 'a-member',
      sessionId: ids.ahead,
      playerId: people.member,
      answer: 'in',
    }
    world.refused('answerSession', answer, 'member', 'forbidden')
    world.ok(
      'registerPayment',
      {
        entryId: 'paid',
        groupId: group,
        from: people.member,
        to: 'pot',
        amount: 2500,
        settles: 'fee',
      },
      'admin',
    )
    world.ok('answerSession', answer, 'member')
  })
})

describe('vouching', () => {
  it('is for members, for someone else, and lets a vouched guest past a vouch policy', () => {
    const world = harness()
    const vouch = { vouchId: 'v1', groupId: group, playerId: people.guest }
    world.refused('vouchFor', vouch, 'guest', 'forbidden')
    world.refused('vouchFor', vouch, 'outsider', 'forbidden')
    world.refused('vouchFor', { ...vouch, playerId: people.member }, 'member', 'forbidden')
    world.ok(
      'setEntryPolicy',
      { groupId: group, policy: { kind: 'signal', signal: 'vouched' } },
      'admin',
    )
    const answer = {
      attendanceId: 'a-guest',
      sessionId: ids.ahead,
      playerId: people.guest,
      answer: 'in',
    }
    world.refused('answerSession', answer, 'guest', 'forbidden')
    world.ok('vouchFor', vouch, 'member')
    world.ok('answerSession', answer, 'guest')
  })
})

describe('ties', () => {
  it('are read and written by organizers only', () => {
    const world = harness()
    const tie = { groupId: group, a: people.member, b: people.dropIn, kind: 'apart' }
    world.refused('setTie', tie, 'member', 'forbidden')
    world.refused('setTie', tie, 'otherAdmin', 'forbidden')
    world.ok('setTie', tie, 'admin')
    expect(world.query('groupTies', { groupId: group }, 'admin')).toMatchObject({
      status: 200,
      body: { result: { ties: [{ kind: 'apart' }] } },
    })
    for (const as of ['member', 'guest', 'teen'] as const) {
      expect(world.query('groupTies', { groupId: group }, as)).toMatchObject({
        body: { error: { code: 'forbidden' } },
      })
    }
    expect(world.query('groupTies', { groupId: group }, 'otherAdmin')).toMatchObject({
      body: { error: { code: 'notFound' } },
    })
  })
})

describe('the pelada a keeper from outside was hired for', () => {
  it('is opened to them by an organizer alone, and stays shut by default', () => {
    const world = harness()
    world.db.put(
      'openCalls',
      OpenCall.parse({
        id: 'call-keeper',
        groupId: group,
        policy: { kind: 'open' },
        status: 'filled',
        openedAt: start,
        spots: 1,
        kind: 'session',
        sessionId: ids.ahead,
        role: 'goalkeeper',
        pays: 5000,
        applications: [{ playerId: people.outsider, status: 'accepted', at: start }],
      }),
    )
    world.db.commit()
    function day(): unknown {
      return world.query('keeperJob', { callId: 'call-keeper' }, 'outsider')
    }
    expect(day()).toMatchObject({ body: { result: { state: 'booked', day: false } } })
    const open = { groupId: group, keeperView: 'day' }
    for (const as of ['member', 'guest', 'outsider', 'otherAdmin'] as const) {
      world.refused('setKeeperView', open, as, 'forbidden')
    }
    world.ok('setKeeperView', open, 'admin')
    expect(world.db.get('groups', group)?.keeperView).toBe('day')
    expect(day()).toMatchObject({ body: { result: { state: 'booked', day: true } } })
    /* Nobody else hired through it learns anything of the day. */
    expect(world.query('keeperJob', { callId: 'call-keeper' }, 'member')).toMatchObject({
      body: { result: { state: 'none' } },
    })
    world.ok('setKeeperView', { groupId: group, keeperView: 'job' }, 'admin')
    expect(day()).toMatchObject({ body: { result: { state: 'booked', day: false } } })
  })
})

describe("a day's polls, voted from outside the group", () => {
  /** The outsider's Player in the group, made when they were hired or answered. */
  const visitor = 'p-outsider-visit'
  /**
   * The outsider answered "in" for the day, hired through a call for it if
   * `role` says so. As P3b writes it (`admitPlayer`): the call names their
   * Person, the day their visitor Player in the group, linked to it.
   */
  function world(role?: 'outfield' | 'goalkeeper'): Harness {
    const made = harness()
    made.db.put(
      'players',
      Player.parse({
        id: visitor,
        firstName: 'Hugo',
        ageBand: 'adult',
        groupId: group,
        personId: people.outsider,
        linkedAt: start,
        standing: { kind: 'visitor' },
      }),
    )
    made.db.put(
      'attendances',
      Attendance.parse({
        id: 'a-outsider-live',
        sessionId: ids.live,
        playerId: visitor,
        answer: 'in',
        answeredAt: start,
        present: null,
      }),
    )
    made.db.put(
      'polls',
      Poll.parse({
        id: 'poll-goal',
        sessionId: ids.live,
        kind: 'bestGoal',
        status: 'open',
        votes: [],
      }),
    )
    if (role !== undefined) {
      made.db.put(
        'openCalls',
        OpenCall.parse({
          id: `call-${role}`,
          groupId: group,
          policy: { kind: 'open' },
          status: 'filled',
          openedAt: start,
          spots: 1,
          kind: 'session',
          sessionId: ids.live,
          role,
          ...(role === 'goalkeeper' ? { pays: 5000 } : {}),
          applications: [{ playerId: people.outsider, status: 'accepted', at: start }],
        }),
      )
    }
    made.db.commit()
    return made
  }
  const vote = { pollId: 'poll-goal', choiceId: people.member }
  /* A ranking is taken only once the day is over: past the voter check, refused as unfinished. */
  const ballot = { pollId: 'poll-best', sessionId: ids.live, ranking: [people.member] }

  it('lets a player hired for the day vote in its polls, as its members do', () => {
    const hired = world('outfield')
    hired.ok('castVote', vote, 'outsider')
    expect(hired.db.get('polls', 'poll-goal')).toMatchObject({
      votes: [{ voterId: visitor, choiceId: people.member }],
    })
    hired.refused('submitBallot', ballot, 'outsider', 'conflict')
    hired.ok('castVote', vote, 'member')
  })

  it('refuses whoever only answered for the day, and anyone of another group', () => {
    const answered = world()
    answered.refused('castVote', vote, 'outsider', 'forbidden')
    answered.refused('submitBallot', ballot, 'outsider', 'forbidden')
    answered.refused('castVote', vote, 'otherAdmin', 'forbidden')
  })

  it('lets a keeper hired from outside vote only where the group opens him the day', () => {
    const keeper = world('goalkeeper')
    keeper.refused('castVote', vote, 'outsider', 'forbidden')
    keeper.refused('submitBallot', ballot, 'outsider', 'forbidden')
    keeper.ok('setKeeperView', { groupId: group, keeperView: 'day' }, 'admin')
    keeper.ok('castVote', vote, 'outsider')
    keeper.ok('setKeeperView', { groupId: group, keeperView: 'job' }, 'admin')
    keeper.refused('castVote', { ...vote, choiceId: null }, 'outsider', 'forbidden')
  })
})

describe('age is ignored', () => {
  const whatsapp = { channel: 'whatsapp', entry: { value: '5521987654321', audience: 'groups' } }
  const availability = {
    availabilityId: 'free',
    role: 'outfield',
    weekdays: [4],
    periods: ['evening'],
    area: 'Tijuca',
  }

  it('asks someone recorded as a minor what it asks an adult, years before their 18th', () => {
    const world = harness()
    world.ok('setContact', whatsapp, 'teen')
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'teen')
    world.ok('postAvailability', availability, 'teen')
    world.ok('updatePerson', { heightCm: 170, weightKg: 60 }, 'teen')
    /* The birth date is kept as it is said, as anyone's. */
    world.ok('updatePerson', { birthDate: '2012-06-15' }, 'teen')
    expect(world.person('teen')).toMatchObject({
      birthDate: '2012-06-15',
      heightCm: 170,
      weightKg: 60,
    })
    /* How they play in the group is the group's to record, as for an adult. */
    world.ok('updatePlayer', { playerId: people.teen, position: 'striker' }, 'admin')
    /* Their post gives their card to whoever runs calls, as an adult's does (C24.20). */
    expect(world.query('networkCards', { playerIds: [people.teen] }, 'otherAdmin')).toMatchObject({
      body: { result: { cards: [{ playerId: people.teen }] } },
    })
  })

  it('lets their group review them as it reviews an adult', () => {
    const world = harness()
    /* The member and the teen both answered for this day: once it ends, they played together. */
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll', courtEntryId: 'court' },
      'admin',
    )
    world.ok(
      'reviewPlayer',
      { reviewId: 'of-teen', groupId: group, playerId: people.teen, overall: 70, attributes: {} },
      'member',
    )
  })
})

describe('a player named on a public page', () => {
  it('is reached only through person search: a shared group or their code', () => {
    const world = harness()
    /* An organizer of another group holding only the id a public page shows. */
    const into = { groupId: ids.otherGroup, membershipId: 'm-new' }
    world.refused(
      'inviteToGroup',
      { ...into, invitationId: 'inv-1', playerId: people.teen },
      'otherAdmin',
      'notFound',
    )
    /* The code the person handed over is the way in, at any age. */
    world.ok('setPersonCode', { code: 'ABCD2345' }, 'teen')
    world.ok(
      'inviteToGroup',
      { ...into, invitationId: 'inv-2', playerId: people.teen, code: 'ABCD2345' },
      'otherAdmin',
    )
  })
})

/*
 * A direct upload (C23.4): the API asks `admitUpload` before it signs, and
 * `recordUpload` writes the row once the file store holds the bytes. Both run
 * the upload's own checks, so a stranger's photo of someone is refused at
 * either step and writes nothing.
 */
describe('photos sent straight to the file store', () => {
  function photo(id: string, playerId: string) {
    return UploadDeclaration.parse({
      kind: 'photo',
      id,
      playerId,
      contentType: 'image/webp',
      size: 40_000,
    })
  }

  function code(response: ReturnType<Harness['backend']['admitUpload']>): string {
    return 'body' in response && 'error' in response.body ? response.body.error.code : ''
  }

  function refusedBoth(world: Harness, declared: UploadDeclaration, as: Person, expected: string) {
    const before = world.snapshot()
    expect(code(world.backend.admitUpload(declared, people[as]))).toBe(expected)
    expect(code(world.backend.recordUpload(declared, people[as]))).toBe(expected)
    expect(world.snapshot(), `a refused upload as ${as} wrote something`).toBe(before)
  }

  it('take the photo of someone recorded as a minor as of anyone', () => {
    const world = harness()
    expect(world.backend.admitUpload(photo('teen-3', people.teen), people.teen)).toEqual({
      status: 204,
    })
    expect(world.backend.recordUpload(photo('teen-3', people.teen), people.teen)).toEqual({
      status: 204,
    })
    expect(world.db.get('photos', 'teen-3')).toMatchObject({
      playerId: people.teen,
      size: 40_000,
      uploadedBy: people.teen,
    })
  })

  it('let only the person or an organizer picture them, and keep an id to its uploader', () => {
    const world = harness()
    refusedBoth(world, photo('of-member', people.member), 'outsider', 'forbidden')
    refusedBoth(world, photo('of-member', people.member), 'dropIn', 'forbidden')
    expect(world.backend.recordUpload(photo('of-member', people.member), people.admin)).toEqual({
      status: 204,
    })
    /* The same upload confirmed again is one photo; someone else's id is not theirs to take. */
    const kept = world.snapshot()
    expect(world.backend.recordUpload(photo('of-member', people.member), people.admin)).toEqual({
      status: 204,
    })
    expect(world.snapshot()).toBe(kept)
    refusedBoth(world, photo('of-member', people.member), 'member', 'conflict')
  })

  it("never give one kind of file an id another kind holds: it would read the other's bytes", () => {
    const world = harness()
    const receipt = UploadDeclaration.parse({
      kind: 'file',
      id: 'receipt-1',
      groupId: ids.group,
      name: 'recibo.pdf',
      contentType: 'application/pdf',
      size: 20_000,
    })
    expect(world.backend.recordUpload(receipt, people.admin)).toEqual({ status: 204 })
    /* Someone of another group, who knows the receipt's id, asks for it as their own media. */
    const media = UploadDeclaration.parse({
      kind: 'media',
      id: 'receipt-1',
      owner: { kind: 'group', groupId: ids.otherGroup },
      contentType: 'image/webp',
      size: 20_000,
    })
    refusedBoth(world, media, 'otherAdmin', 'conflict')
    refusedBoth(world, photo('receipt-1', people.otherAdmin), 'otherAdmin', 'conflict')
  })
})

/*
 * These commands write a row under an id the caller sends: an attendance
 * (`joinByInvite`, `answerSession`, both callable with no account, and an
 * accepted call) or a vouch. Attendances decide who pays the court and who
 * may review whom; a vouch is a trust signal of the entry policy. An id that
 * names another person's, session's or group's row is refused with
 * `conflict` (C23.12, found by this suite in C23.9); someone's own
 * attendance keeps its id whatever id the caller sends.
 */
describe('ids the caller sends', () => {
  const taken = `a-${ids.live}-${people.member}`

  it("never let a link's newcomer write over someone's attendance", () => {
    const world = harness()
    world.ok('createInvite', { inviteId: 'abcd0001', groupId: group, requires: 'nothing' }, 'admin')
    world.refused(
      'joinByInvite',
      {
        inviteId: 'abcd0001',
        playerId: 'p-new',
        membershipId: 'm-new',
        attendanceId: taken,
        firstName: 'Novo',
        goalkeeper: false,
        answer: 'in',
        sessionId: ids.ahead,
        phoneConfirmed: false,
      },
      null,
      'conflict',
    )
  })

  it("never let an answer write over someone else's attendance", () => {
    const world = harness()
    world.refused(
      'answerSession',
      { attendanceId: taken, sessionId: ids.ahead, playerId: people.guest, answer: 'in' },
      null,
      'conflict',
    )
  })

  it("never let an accepted call write over someone's attendance", () => {
    const world = harness()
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
    const accept = {
      callId: 'call-1',
      playerId: people.outsider,
      decision: 'accepted',
      membershipId: 'm-call',
      teamId: 't-call',
    }
    world.refused('decideApplication', { ...accept, attendanceId: taken }, 'admin', 'conflict')
    world.ok('decideApplication', { ...accept, attendanceId: 'a-call' }, 'admin')
    expect(world.db.get('attendances', taken)).toMatchObject({
      sessionId: ids.live,
      playerId: people.member,
    })
    /* Accepted, the person gets a Player in the group, named by the membership id sent. */
    expect(world.db.get('players', 'm-call')).toMatchObject({ personId: people.outsider })
    expect(world.db.get('attendances', 'a-call')).toMatchObject({
      sessionId: ids.ahead,
      playerId: 'm-call',
    })
  })

  it("never let a new day write over another group's session and its court price", () => {
    const world = harness()
    world.refused(
      'createSession',
      {
        sessionId: ids.otherLive,
        groupId: group,
        venueId: ids.venue,
        playersPerTeam: 5,
        matchMinutes: 10,
        startsAt: '2026-12-24T22:00:00.000Z',
        courtCost: 0,
      },
      'admin',
      'conflict',
    )
  })

  it("never let a vouch write over another group's vouch", () => {
    const world = harness()
    world.ok('vouchFor', { vouchId: 'v1', groupId: group, playerId: people.guest }, 'member')
    world.refused(
      'vouchFor',
      { vouchId: 'v1', groupId: ids.otherGroup, playerId: people.outsider },
      'otherAdmin',
      'conflict',
    )
  })
})
