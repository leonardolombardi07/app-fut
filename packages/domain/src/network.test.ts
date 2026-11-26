import { describe, expect, it } from 'vitest'
import { awaiting, fitsRole, spotsLeft } from './community'
import { AttendanceId, GroupId, Instant, PlayerId, SessionId } from './ids'
import { networkCardOf, outsiderProfile } from './network'
import { type Player } from './player'
import { type Attendance, type Session } from './session'
import { evaluateEntry } from './trust'

const ana = PlayerId.parse('ana')
const at = Instant.parse('2026-11-01T12:00:00.000Z')

function player(overrides: Partial<Player> = {}): Player {
  return {
    id: ana,
    name: 'Ana Souza',
    position: 'midfielder',
    account: { kind: 'claimed', identityVerified: false },
    ageBand: 'adult',
    ...overrides,
  }
}

function session(id: string, group: string, status: Session['status'] = 'finished') {
  return { id: SessionId.parse(id), groupId: GroupId.parse(group), status }
}

function said(sessionId: string, present: boolean | null): Attendance {
  return {
    id: AttendanceId.parse(`${sessionId}-ana`),
    sessionId: SessionId.parse(sessionId),
    playerId: ana,
    answer: 'in',
    answeredAt: at,
    present,
  }
}

describe('network card', () => {
  const sessions = [
    session('s1', 'g1'),
    session('s2', 'g1'),
    session('s3', 'g2'),
    session('s4', 'g2', 'scheduled'),
  ]

  it('counts days played, groups and show-up across every group', () => {
    const card = networkCardOf(player(), {
      attendances: [said('s1', true), said('s2', false), said('s3', null), said('s4', null)],
      sessions,
      vouches: [{ playerId: ana, groupId: GroupId.parse('g2') }],
    })
    /* s2 was a no-show; s4 is still ahead and counts for nothing. */
    expect(card).toMatchObject({ days: 2, groups: 2, reliability: 67, vouches: 1, phone: true })
  })

  it('has nothing to show about a minor', () => {
    expect(
      networkCardOf(player({ ageBand: 'teen' }), { attendances: [], sessions, vouches: [] }),
    ).toBeUndefined()
  })

  it('feeds a policy that asks for games with days played, never more', () => {
    const card = networkCardOf(player(), {
      attendances: [said('s1', true), said('s3', true)],
      sessions,
      vouches: [],
    })
    if (!card) throw new Error('an adult has a card')
    const profile = outsiderProfile(card, { vouched: false, hasDebt: false })
    expect(evaluateEntry({ kind: 'minGames', games: 2 }, profile).allowed).toBe(true)
    expect(evaluateEntry({ kind: 'minGames', games: 3 }, profile).allowed).toBe(false)
  })
})

describe('calls', () => {
  it('fills by accepted answers only, and knows whose move it is', () => {
    const applications = [
      { status: 'accepted' },
      { status: 'pending' },
      { status: 'invited' },
      { status: 'declined' },
    ]
    expect(spotsLeft({ spots: 2, applications })).toBe(1)
    expect(applications.map((row) => awaiting(row))).toEqual([null, 'group', 'player', null])
  })

  it('lets someone free in either role fill any call', () => {
    expect(fitsRole('either', 'goalkeeper')).toBe(true)
    expect(fitsRole('outfield', 'goalkeeper')).toBe(false)
  })
})
