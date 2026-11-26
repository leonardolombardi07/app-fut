import { describe, expect, it } from 'vitest'
import {
  BoardTeam,
  CountryCode,
  Instant,
  MatchEventId,
  MatchId,
  PlayerId,
  SessionId,
  TeamId,
  ageOn,
  cardsOf,
  countryCodes,
  insertCard,
  matchPerformances,
  moveTeam,
  performanceBand,
  reverseChanges,
  shownAge,
  squadOf,
  teamChanges,
  type BoardPick,
  type Match,
  type MatchEvent,
} from './index'

function p(name: string): PlayerId {
  return PlayerId.parse(name)
}
function team(id: string, order: number, slots: string[], bench: string[] = []): BoardTeam {
  return BoardTeam.parse({
    id,
    name: id,
    kit: id === 'a' ? 'blue' : id === 'b' ? 'orange' : 'green',
    order,
    cardOrder: [],
    lineup: { formation: [slots.length - 1], slots, bench },
  })
}
const a = TeamId.parse('a')
const b = TeamId.parse('b')
const c = TeamId.parse('c')
const board = [team('a', 0, ['a0', 'a1', 'a2'], ['a3']), team('b', 1, ['b0', 'b1', 'b2'])]

describe('a card dropped on the board', () => {
  it('reorders inside a team without moving anyone on the pitch', () => {
    const next = insertCard(board, { playerId: p('a2'), teamId: a }, a, 0)
    expect(next[0] && cardsOf(next[0])).toEqual(['a2', 'a0', 'a1', 'a3'])
    /* Dropped on top, and still not the goalkeeper. */
    expect(next[0]?.lineup).toEqual(board[0]?.lineup)
  })

  it('lands where it was dropped in another team, on the bench of a full one', () => {
    const next = insertCard(board, { playerId: p('a1'), teamId: a }, b, 1)
    expect(next[1] && cardsOf(next[1])).toEqual(['b0', 'a1', 'b1', 'b2'])
    expect(next[1]?.lineup.bench).toEqual(['a1'])
    /* The team they left does not play short with someone on its bench. */
    expect(next[0]?.lineup).toMatchObject({ slots: ['a0', 'a3', 'a2'], bench: [] })
  })

  it('fills the hole the first of two drags left', () => {
    const uneven = [team('a', 0, ['a0', 'a1', 'a2']), team('b', 1, ['b0', 'b1', 'b2'])]
    const one = insertCard(uneven, { playerId: p('a1'), teamId: a }, b, 0)
    const two = insertCard(one, { playerId: p('b1'), teamId: b }, a, 3)
    expect(two[0]?.lineup).toMatchObject({ slots: ['a0', 'b1', 'a2'], bench: [] })
    expect(two[1]?.lineup).toMatchObject({ slots: ['b0', 'a1', 'b2'], bench: [] })
  })

  it('changes nothing for a drop in place, or someone already in that team', () => {
    expect(insertCard(board, { playerId: p('a1'), teamId: a }, a, 1)).toBe(board)
    const shared = insertCard(board, { playerId: p('a0'), teamId: null }, b, 0)
    expect(insertCard(shared, { playerId: p('a0'), teamId: a }, b, 2)).toBe(shared)
  })

  it('never loses, repeats or invents a card under thousands of drops', { timeout: 60_000 }, () => {
    let current = board
    let state = 11
    function random(size: number): number {
      state = (state * 16_807) % 2_147_483_647
      return state % size
    }
    const everyone = ['a0', 'a1', 'a2', 'a3', 'b0', 'b1', 'b2', 'w'].map(p)
    for (let step = 0; step < 5000; step++) {
      const playerId = everyone[random(everyone.length)] ?? p('w')
      const from = current.find((row) => squadOf(row.lineup).includes(playerId))
      const pick: BoardPick = { playerId, teamId: from?.id ?? null }
      current = insertCard(current, pick, random(2) === 0 ? a : b, random(6))
      const cards = current.flatMap(cardsOf)
      expect(new Set(cards).size).toBe(cards.length)
      for (const row of current) {
        expect(BoardTeam.safeParse(row).success).toBe(true)
        expect([...cardsOf(row)].sort()).toEqual([...squadOf(row.lineup)].sort())
      }
    }
  })

  it('moves a column', () => {
    const three = [...board, team('c', 2, ['c0', 'c1'])]
    expect(moveTeam(three, c, 0).map((row) => [row.id, row.order])).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2],
    ])
    expect(moveTeam(three, b, 1)).toBe(three)
  })
})

describe('team changes', () => {
  it('only carry what changed, and reverse exactly', () => {
    const next = insertCard(board, { playerId: p('w'), teamId: null }, b, 0)
    const changes = teamChanges(board, next)
    expect(changes.map((change) => change.teamId)).toEqual(['b'])
    expect(reverseChanges(reverseChanges(changes))).toEqual(changes)
    expect(teamChanges(board, [...board])).toEqual([])
  })
})

describe('age and country', () => {
  const now = Instant.parse('2026-11-22T12:00:00.000Z')
  it('counts whole years', () => {
    expect(ageOn('1996-11-22', now)).toBe(30)
    expect(ageOn('1996-11-23', now)).toBe(29)
  })
  it('never shows the age of a minor', () => {
    expect(shownAge({ birthDate: '1996-01-01', ageBand: 'adult' }, now)).toBe(30)
    expect(shownAge({ birthDate: '2011-01-01', ageBand: 'adult' }, now)).toBeNull()
    expect(shownAge({ birthDate: '1996-01-01', ageBand: 'teen' }, now)).toBeNull()
    expect(shownAge({ ageBand: 'adult' }, now)).toBeNull()
  })
  it('takes only real countries', () => {
    expect(countryCodes).toHaveLength(249)
    expect(CountryCode.safeParse('BR').success).toBe(true)
    expect(CountryCode.safeParse('ZZ').success).toBe(false)
  })
})

describe('performance in a match', () => {
  const home = team('a', 0, ['a0', 'a1', 'a2'])
  const away = team('b', 1, ['b0', 'b1', 'b2'])
  const match: Match = {
    id: MatchId.parse('m'),
    context: { kind: 'session', sessionId: SessionId.parse('s'), sides: { home, away } },
    homeTeamId: a,
    awayTeamId: b,
    status: 'finished',
  }
  const goal: MatchEvent = {
    id: MatchEventId.parse('g'),
    matchId: match.id,
    at: Instant.parse('2026-11-19T21:02:00.000Z'),
    seq: 0,
    recordedBy: p('a0'),
    source: 'admin',
    status: 'official',
    type: 'goal',
    teamId: a,
    scorerId: p('a1'),
    assistId: p('a2'),
  }

  it('adds up what was recorded', () => {
    const scores = matchPerformances(match, [goal])
    expect(scores.get(p('a1'))).toMatchObject({ score: 7.5, goals: 1 })
    expect(scores.get(p('a2'))).toMatchObject({ score: 7.1, assists: 1 })
    expect(scores.get(p('a0'))?.score).toBe(7.5)
    /* Losing alone is an ordinary night, not a bad one. */
    const lost = scores.get(p('b1'))?.score ?? 0
    expect(lost).toBe(5.7)
    expect(performanceBand(lost)).toBe('middle')
  })

  it('gives no winner before the end, and scores nobody without lineups', () => {
    const live = matchPerformances({ ...match, status: 'live' }, [])
    expect([...live.values()].every((row) => row.score === 6)).toBe(true)
    const empty = { formation: [1], slots: [null, null], bench: [] }
    const bare: Match = {
      ...match,
      context: {
        kind: 'session',
        sessionId: SessionId.parse('s'),
        sides: { home: { ...home, lineup: empty }, away: { ...away, lineup: empty } },
      },
    }
    expect(matchPerformances(bare, [goal]).size).toBe(0)
  })
})
