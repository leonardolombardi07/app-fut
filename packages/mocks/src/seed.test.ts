import { balances, rosterOf, scoreOf } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { createSeed, fixedNow, personas, seedIds } from './seed'

describe('createSeed', () => {
  const seed = createSeed(new Date(fixedNow))

  it('is deterministic for a given now', () => {
    expect(createSeed(new Date(fixedNow))).toEqual(seed)
  })

  it('references only entities that exist', () => {
    const playerIds = new Set<string>(seed.players.map((player) => player.id))
    const teamIds = new Set<string>([
      ...seed.teams.map((team) => team.id),
      ...seed.competitions.flatMap((competition) => competition.teams.map((team) => team.id)),
    ])
    for (const persona of Object.values(personas)) expect(playerIds.has(persona)).toBe(true)
    for (const membership of seed.memberships) expect(playerIds.has(membership.playerId)).toBe(true)
    for (const attendance of seed.attendances) expect(playerIds.has(attendance.playerId)).toBe(true)
    for (const match of seed.matches) {
      expect(teamIds.has(match.homeTeamId)).toBe(true)
      expect(teamIds.has(match.awayTeamId)).toBe(true)
    }
    for (const event of seed.matchEvents) {
      if (event.type === 'goal' && event.scorerId) expect(playerIds.has(event.scorerId)).toBe(true)
    }
  })

  it('has an upcoming session with 14 of 16 places taken, in the future', () => {
    const next = seed.sessions.find((session) => session.id === seedIds.nextSession)
    expect(next).toBeDefined()
    if (!next) return
    expect(next.startsAt > fixedNow).toBe(true)
    const roster = rosterOf(
      next.capacity,
      seed.attendances.filter((attendance) => attendance.sessionId === next.id),
    )
    expect(roster.confirmed).toHaveLength(14)
    expect(roster.waitlist).toHaveLength(0)
    expect(roster.out).toHaveLength(2)
  })

  it('has history with goals and some open debts', () => {
    const finished = seed.matches.filter((match) => match.status === 'finished')
    expect(finished.length).toBeGreaterThan(20)
    const totalGoals = finished.reduce((sum, match) => {
      const score = scoreOf(
        match,
        seed.matchEvents.filter((event) => event.matchId === match.id),
      )
      return sum + score.home + score.away
    }, 0)
    expect(totalGoals).toBeGreaterThan(20)
    const owing = [...balances(seed.ledger).values()].filter((balance) => balance > 0)
    expect(owing.length).toBeGreaterThanOrEqual(3)
  })
})
