import { describe, expect, it } from 'vitest'
import {
  accountRouteCommands,
  operatorOnlyField,
  ErasureId,
  Instant,
  erasedCommandInput,
  erasureCommandId,
  erasureDueAt,
  forgottenCommandInput,
  forgottenName,
  forgottenPlayer,
  mayAskErasure,
  nextForgottenNumber,
  Player,
  PlayerLink,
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

describe('forgetting a Player (decision D)', () => {
  const ze = Player.parse({
    id: 'p-ze',
    firstName: 'José',
    lastName: 'Silva',
    nickname: 'Seu Zé',
    ageBand: 'adult',
    position: 'centreBack',
    birthDate: '1950-01-02',
    country: 'BR',
    club: 'Juventus da Mooca',
    heightCm: 170,
    weightKg: 80,
    photo: 'photo-ze',
    contact: { phone: { value: '5521987650001', audience: 'groups' } },
    groupId: 'g',
    membershipId: 'm-ze',
    standing: {
      kind: 'member',
      role: 'guest',
      billing: 'unset',
      joinedAt: '2026-01-01T00:00:00.000Z',
    },
  })

  it('numbers past the highest given in the group, never reusing one', () => {
    expect(nextForgottenNumber([], [])).toBe(1)
    expect(nextForgottenNumber([{}, { forgotten: 3 }, { forgotten: 1 }], [])).toBe(4)
    /* A forgotten Player joined into another keeps its number given. */
    const joined = PlayerLink.parse({
      id: 'l1',
      at: '2026-12-14T12:00:00.000Z',
      groupId: 'g',
      playerId: 'p-keep',
      kind: 'joined',
      merged: 'p-gone',
      mergedName: 'Jogador 5',
      mergedForgotten: 5,
    })
    expect(nextForgottenNumber([{ forgotten: 3 }], [joined])).toBe(6)
    expect(forgottenName(4)).toBe('Jogador 4')
  })

  it("keeps the label, the pitch and the group's standing; nothing of who they were", () => {
    const forgotten = forgottenPlayer(ze, 7)
    expect(forgotten).toEqual({
      id: 'p-ze',
      firstName: 'Jogador 7',
      forgotten: 7,
      ageBand: 'adult',
      position: 'centreBack',
      groupId: 'g',
      membershipId: 'm-ze',
      standing: {
        kind: 'member',
        role: 'guest',
        billing: 'unset',
        joinedAt: '2026-01-01T00:00:00.000Z',
      },
    })
  })

  it('leaves the log saying only the label of that Player, and nothing of anyone else', () => {
    const added = {
      groupId: 'g',
      players: [
        {
          playerId: 'p-ze',
          membershipId: 'm-ze',
          firstName: 'José',
          nickname: 'Seu Zé',
          club: 'X',
          position: 'centreBack',
        },
        { playerId: 'p-ana', membershipId: 'm-ana', firstName: 'Ana' },
      ],
    }
    expect(forgottenCommandInput('addPlayers', added, 'p-ze', 7)).toEqual({
      groupId: 'g',
      players: [
        { playerId: 'p-ze', membershipId: 'm-ze', firstName: 'Jogador 7', position: 'centreBack' },
        { playerId: 'p-ana', membershipId: 'm-ana', firstName: 'Ana' },
      ],
    })
    expect(
      forgottenCommandInput(
        'updatePlayer',
        { playerId: 'p-ze', firstName: 'Zé', foot: 'left' },
        'p-ze',
        7,
      ),
    ).toEqual({ playerId: 'p-ze', foot: 'left' })
    expect(
      forgottenCommandInput('updatePlayer', { playerId: 'p-ana', firstName: 'A' }, 'p-ze', 7),
    ).toBe(undefined)
    expect(forgottenCommandInput('addPlayers', { groupId: 'g', players: [] }, 'p-ze', 7)).toBe(
      undefined,
    )
    expect(forgottenCommandInput('addCharge', { playerId: 'p-ze' }, 'p-ze', 7)).toBe(undefined)
  })
})

describe("the operator's fields", () => {
  it("refuses a forget's reason from anyone but the operator, and nothing else", () => {
    expect(operatorOnlyField('forgetPlayer', { groupId: 'g', playerId: 'p', reason: 'x' })).toBe(
      'reason',
    )
    expect(operatorOnlyField('forgetPlayer', { groupId: 'g', playerId: 'p' })).toBeNull()
    expect(operatorOnlyField('updatePlayer', { reason: 'x' })).toBeNull()
    /* Server-only commands are refused whole to clients, whatever they carry. */
    expect(accountRouteCommands.has('restoreOrganizer')).toBe(true)
    expect(accountRouteCommands.has('requestErasure')).toBe(true)
  })
})
