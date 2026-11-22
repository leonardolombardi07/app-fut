import { describe, expect, it } from 'vitest'
import { championOf, deriveBracket, pendingPairings, winnerOf } from './bracket'
import { CompetitionId, Instant, MatchEventId, MatchId, PlayerId, TeamId } from './ids'
import { type Match, type MatchEvent } from './match'

const competitionId = CompetitionId.parse('cup')
const at = Instant.parse('2026-11-19T21:00:00Z')
const recordedBy = PlayerId.parse('admin')

function teams(count: number): TeamId[] {
  return Array.from({ length: count }, (_, index) =>
    TeamId.parse(`t${String(index + 1).padStart(2, '0')}`),
  )
}

/** Small deterministic generator, so a failing tournament can be replayed. */
function createRandom(seed: number): () => number {
  let state = seed
  return function next() {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state / 4_294_967_296
  }
}

type World = { matches: Match[]; events: Map<MatchId, MatchEvent[]> }

/** Play one pairing to a finish: random score, and a decider when it ends level. */
function play(
  world: World,
  pairing: { round: number; slot: number; home: TeamId; away: TeamId },
  random: () => number,
): void {
  const id = MatchId.parse(`m-${pairing.round}-${pairing.slot}`)
  const base = {
    matchId: id,
    at,
    recordedBy,
    source: 'admin' as const,
    status: 'official' as const,
  }
  const events: MatchEvent[] = []
  let seq = 0
  for (const teamId of [pairing.home, pairing.away]) {
    const goals = Math.floor(random() * 4)
    for (let goal = 0; goal < goals; goal++) {
      events.push({
        ...base,
        id: MatchEventId.parse(`${id}-${seq}`),
        seq: seq++,
        type: 'goal',
        teamId,
      })
    }
  }
  const homeGoals = events.filter(
    (event) => event.type === 'goal' && event.teamId === pairing.home,
  ).length
  if (homeGoals * 2 === events.length) {
    events.push({
      ...base,
      id: MatchEventId.parse(`${id}-${seq}`),
      seq,
      type: 'decider',
      teamId: random() < 0.5 ? pairing.home : pairing.away,
    })
  }
  world.matches.push({
    id,
    context: { kind: 'competition', competitionId, round: pairing.round, slot: pairing.slot },
    homeTeamId: pairing.home,
    awayTeamId: pairing.away,
    status: 'finished',
  })
  world.events.set(id, events)
}

describe('knockout bracket', () => {
  it('keeps the best seeds apart and gives them the byes', () => {
    const four = deriveBracket(teams(4), [], new Map())
    expect(four[0]?.map((slot) => [slot.home, slot.away])).toEqual([
      ['t01', 't04'],
      ['t02', 't03'],
    ])
    const five = deriveBracket(teams(5), [], new Map())
    /* Eight places, five teams: seeds 1 to 3 go straight through. */
    expect(
      five[0]
        ?.filter((slot) => slot.bye)
        .map((slot) => slot.winner)
        .sort(),
    ).toEqual(['t01', 't02', 't03'])
    expect(pendingPairings(five)).toEqual([
      { round: 1, slot: 1, home: 't04', away: 't05' },
      { round: 2, slot: 1, home: 't02', away: 't03' },
    ])
    expect(deriveBracket(teams(1), [], new Map())).toEqual([])
  })

  it('needs a decider to settle a draw, and the latest one counts', () => {
    const [home, away] = teams(2)
    if (!home || !away) throw new Error('unreachable')
    const match: Match = {
      id: MatchId.parse('m'),
      context: { kind: 'competition', competitionId, round: 1, slot: 0 },
      homeTeamId: home,
      awayTeamId: away,
      status: 'finished',
    }
    const base = {
      matchId: match.id,
      at,
      recordedBy,
      source: 'admin' as const,
      status: 'official' as const,
    }
    expect(winnerOf(match, [])).toBeUndefined()
    const first: MatchEvent = {
      ...base,
      id: MatchEventId.parse('d1'),
      seq: 0,
      type: 'decider',
      teamId: home,
    }
    const second: MatchEvent = {
      ...base,
      id: MatchEventId.parse('d2'),
      seq: 1,
      type: 'decider',
      teamId: away,
    }
    expect(winnerOf(match, [first])).toBe(home)
    expect(winnerOf(match, [first, second])).toBe(away)
    /* An unfinished match has no winner yet, whatever the score. */
    expect(winnerOf({ ...match, status: 'live' }, [first])).toBeUndefined()
  })

  it('always ends with one champion after exactly n - 1 matches', () => {
    for (let count = 2; count <= 17; count++) {
      for (let run = 0; run < 60; run++) {
        const random = createRandom(count * 1000 + run)
        const ids = teams(count)
        const world: World = { matches: [], events: new Map() }
        let bracket = deriveBracket(ids, world.matches, world.events)
        let guard = 0
        for (
          let pending = pendingPairings(bracket);
          pending.length > 0;
          pending = pendingPairings(bracket)
        ) {
          for (const pairing of pending) play(world, pairing, random)
          bracket = deriveBracket(ids, world.matches, world.events)
          guard += 1
          expect(guard).toBeLessThan(10)
        }
        const champion = championOf(bracket)
        expect(champion, `teams=${count} run=${run}`).toBeDefined()
        expect(world.matches, `teams=${count} run=${run}`).toHaveLength(count - 1)
        /* Every team but the champion lost exactly once. */
        const losers = bracket
          .flat()
          .flatMap((slot) =>
            slot.match && slot.winner ? [slot.winner === slot.home ? slot.away : slot.home] : [],
          )
        expect(new Set(losers).size).toBe(count - 1)
        expect(losers).not.toContain(champion)
      }
    }
  })

  it('reopens later rounds when an earlier result is corrected', () => {
    const ids = teams(4)
    const world: World = { matches: [], events: new Map() }
    const random = createRandom(7)
    for (const pairing of pendingPairings(deriveBracket(ids, world.matches, world.events))) {
      play(world, pairing, random)
    }
    const before = deriveBracket(ids, world.matches, world.events)
    const final = pendingPairings(before)[0]
    if (!final) throw new Error('final should be pending')
    play(world, final, random)
    expect(championOf(deriveBracket(ids, world.matches, world.events))).toBeDefined()

    /* Flip the first semi-final with a late decider-less correction: give the loser two goals. */
    const semi = world.matches[0]
    if (!semi) throw new Error('unreachable')
    const loser = before[0]?.[0]?.winner === semi.homeTeamId ? semi.awayTeamId : semi.homeTeamId
    const events = world.events.get(semi.id) ?? []
    const base = {
      matchId: semi.id,
      at,
      recordedBy,
      source: 'admin' as const,
      status: 'official' as const,
    }
    world.events.set(semi.id, [
      ...events,
      ...[90, 91, 92, 93, 94].map((seq): MatchEvent => ({
        ...base,
        id: MatchEventId.parse(`fix-${seq}`),
        seq,
        type: 'goal',
        teamId: loser,
      })),
    ])
    const after = deriveBracket(ids, world.matches, world.events)
    /* The stored final was between other teams, so it no longer counts. */
    expect(after[0]?.[0]?.winner).toBe(loser)
    expect(championOf(after)).toBeUndefined()
    expect(pendingPairings(after)).toHaveLength(1)
  })
})
