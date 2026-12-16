import { SessionId } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { heldCallById } from '@repo/rules/call-applications'
import { harness, ids, people } from './fixture'

/**
 * Someone from outside the group, booked onto a pelada through an open call
 * (C30.16). They are the group's visitor, not a member: the day still lets
 * them, or an organizer for them, give the place up with an "out", and the
 * call's spot opens again. Nothing else opens to them.
 */
describe('a visitor booked onto a day through a call', () => {
  const visitor = 'm-booked'
  const answer = { attendanceId: 'a-booked', sessionId: ids.ahead, playerId: visitor }

  function booked(): ReturnType<typeof harness> {
    const world = harness()
    world.ok(
      'openCall',
      {
        kind: 'session',
        callId: 'call-booked',
        groupId: ids.group,
        sessionId: ids.ahead,
        role: 'outfield',
        spots: 1,
        policy: { kind: 'open' },
      },
      'admin',
    )
    world.ok('applyToCall', { callId: 'call-booked' }, 'outsider')
    world.ok(
      'decideApplication',
      {
        callId: 'call-booked',
        applicantId: people.outsider,
        decision: 'accepted',
        attendanceId: 'a-booked',
        membershipId: visitor,
        teamId: 't-booked',
      },
      'admin',
    )
    expect(world.db.get('attendances', 'a-booked')).toMatchObject({
      playerId: visitor,
      answer: 'in',
      booked: 'call-booked',
    })
    return world
  }

  function givenUp(world: ReturnType<typeof harness>): void {
    expect(world.db.get('attendances', 'a-booked')).toMatchObject({ answer: 'out' })
    expect(world.db.get('attendances', 'a-booked')).not.toHaveProperty('booked')
    /* Its applications folded in, however it keeps them (a new call keeps rows). */
    const call = heldCallById(world.db, 'call-booked')
    expect(call).toMatchObject({ status: 'open' })
    expect(call?.applications).toEqual([
      expect.objectContaining({ playerId: people.outsider, status: 'withdrawn' }),
    ])
  }

  it('answers "out" themself, which gives the place up and opens the spot', () => {
    const world = booked()
    world.ok('answerSession', { ...answer, answer: 'out' }, 'outsider')
    givenUp(world)
  })

  it('is answered "out" by an organizer', () => {
    const world = booked()
    world.ok('answerSession', { ...answer, answer: 'out' }, 'admin')
    givenUp(world)
  })

  it('is answered for by nobody else, and writes nothing when refused', () => {
    for (const as of ['member', 'guest', 'otherAdmin'] as const) {
      const world = booked()
      world.refused('answerSession', { ...answer, answer: 'out' }, as, 'forbidden')
      expect(world.db.get('attendances', 'a-booked')).toMatchObject({
        answer: 'in',
        booked: 'call-booked',
      })
    }
  })

  it('cannot answer "in" once the place is given up: that needs the call again', () => {
    const world = booked()
    world.ok('answerSession', { ...answer, answer: 'out' }, 'outsider')
    world.refused('answerSession', { ...answer, answer: 'in' }, 'outsider', 'forbidden')
    expect(world.db.get('attendances', 'a-booked')).toMatchObject({ answer: 'out' })
  })

  it('keeps the place once the day has started, as cancelling on the call does', () => {
    for (const as of ['outsider', 'admin'] as const) {
      const world = booked()
      const ahead = world.db.get('sessions', ids.ahead)
      if (ahead === undefined) throw new Error('The fixture has a day ahead')
      world.db.put('sessions', { ...ahead, status: 'live' })
      world.db.commit()
      world.refused('answerSession', { ...answer, answer: 'out' }, as, 'conflict')
      expect(world.db.get('attendances', 'a-booked')).toMatchObject({
        answer: 'in',
        booked: 'call-booked',
      })
      expect(heldCallById(world.db, 'call-booked')?.applications).toEqual([
        expect.objectContaining({ status: 'accepted' }),
      ])
    }
  })

  it('opens no other day of the group to them', () => {
    const world = booked()
    const ahead = world.db.get('sessions', ids.ahead)
    if (ahead === undefined) throw new Error('The fixture has a day ahead')
    world.db.put('sessions', { ...ahead, id: SessionId.parse('session-later') })
    world.db.commit()
    world.refused(
      'answerSession',
      { attendanceId: 'a-other', sessionId: 'session-later', playerId: visitor, answer: 'out' },
      'outsider',
      'forbidden',
    )
    expect(world.db.get('attendances', 'a-other')).toBeUndefined()
  })
})
