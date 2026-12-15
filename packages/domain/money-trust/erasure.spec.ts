import { describe, expect, it } from 'vitest'
import {
  ErasureId,
  Instant,
  erasedCommandInput,
  erasureCommandId,
  erasureDueAt,
  mayAskErasure,
  soleOrganizerGroups,
} from '../src/index'

/*
 * The rules of asking to be erased (C27.14, decision 65): how fresh a sign-in
 * must be, when the grace ends, and who must hand a group over first.
 */

const signedIn = Instant.parse('2026-12-14T12:00:00.000Z')

function after(seconds: number) {
  return Instant.parse(new Date(Date.parse(signedIn) + seconds * 1000).toISOString())
}

describe('a fresh sign-in', () => {
  it('may ask within ten minutes of signing in, and not after', () => {
    expect(mayAskErasure(signedIn, after(0))).toBe(true)
    expect(mayAskErasure(signedIn, after(9 * 60 + 59))).toBe(true)
    expect(mayAskErasure(signedIn, after(10 * 60))).toBe(true)
    expect(mayAskErasure(signedIn, after(10 * 60 + 1))).toBe(false)
    expect(mayAskErasure(signedIn, after(30 * 24 * 60 * 60))).toBe(false)
  })

  it('takes a start a little ahead of the clock, not one far ahead', () => {
    expect(mayAskErasure(signedIn, after(-30))).toBe(true)
    expect(mayAskErasure(signedIn, after(-120))).toBe(false)
  })
})

describe('the grace', () => {
  it('ends seven days after asking, to the millisecond', () => {
    expect(erasureDueAt(signedIn)).toBe('2026-12-21T12:00:00.000Z')
  })
})

describe('the only organizer', () => {
  const selves = new Set(['me', 'me~g2'])

  it('names each group where every organizer is one of their own Players', () => {
    const organizers = [
      { groupId: 'g1', playerId: 'me' },
      { groupId: 'g2', playerId: 'me~g2' },
      { groupId: 'g2', playerId: 'someone' },
      { groupId: 'g3', playerId: 'someone-else' },
    ]
    expect(soleOrganizerGroups(selves, organizers)).toEqual(['g1'])
  })

  it('names nothing when they organize nothing', () => {
    expect(soleOrganizerGroups(selves, [{ groupId: 'g3', playerId: 'someone' }])).toEqual([])
  })
})

describe('what the log keeps of an erased person', () => {
  it('drops who they said they are from their own commands, and keeps the shape', () => {
    expect(
      erasedCommandInput('updatePerson', {
        firstName: 'Bruno',
        nickname: 'Bru',
        birthDate: '1990-01-01',
        position: 'ST',
        foot: 'right',
      }),
    ).toEqual({ position: 'ST', foot: 'right' })
    expect(erasedCommandInput('setPersonCode', { code: 'BRUN2345' })).toEqual({ code: null })
    expect(erasedCommandInput('setContact', { channel: 'phone', entry: '+5521999990000' })).toEqual(
      { channel: 'phone', entry: null },
    )
    expect(
      erasedCommandInput('postAvailability', {
        availabilityId: 'a',
        role: 'outfield',
        weekdays: [2],
        periods: ['evening'],
        area: 'Tijuca',
        note: 'Depois das 19h',
      }),
    ).toEqual({
      availabilityId: 'a',
      role: 'outfield',
      weekdays: [2],
      periods: ['evening'],
      area: '-',
    })
  })

  it('leaves alone a command that says nothing about them', () => {
    expect(erasedCommandInput('registerPayment', { amount: 3000 })).toBeUndefined()
    expect(erasedCommandInput('updatePerson', 'not an object')).toBeUndefined()
  })

  it('names one command id per request, so a run cut short is never a second erasure', () => {
    expect(erasureCommandId(ErasureId.parse('e-1'))).toBe(erasureCommandId(ErasureId.parse('e-1')))
    expect(erasureCommandId(ErasureId.parse('e-1'))).not.toBe(
      erasureCommandId(ErasureId.parse('e-2')),
    )
  })
})
