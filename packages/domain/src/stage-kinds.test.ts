import { describe, expect, it } from 'vitest'
import { championshipOf, goalsCount, isPlayed, reconcile, tableOf } from './championship'
import { type Stage } from './competition'
import { Instant, MatchEventId, PlayerId, StageId, TeamId, type MatchId } from './ids'
import { Match, MatchEvent } from './match'
import { presetFor, type StageNames } from './presets'
import { simulateChampionship, trialCompetition } from './simulation'

const names: StageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata',
  playoff: 'Play',
  final: 'Final',
  swiss: 'Suíço',
  doubleElimination: 'Dupla',
}
const at = Instant.parse('2026-12-01T21:00:00.000Z')
const organizer = PlayerId.parse('o')

type World = { matches: Map<MatchId, Match>; events: Map<MatchId, MatchEvent[]> }

let sequence = 0
function log(world: World, match: Match, body: Record<string, unknown>): void {
  sequence += 1
  const entry = MatchEvent.parse({
    id: MatchEventId.parse(`k${String(sequence)}`),
    matchId: match.id,
    at,
    seq: sequence,
    recordedBy: organizer,
    source: 'admin',
    status: 'official',
    ...body,
  })
  world.events.set(match.id, [...(world.events.get(match.id) ?? []), entry])
}

function sync(competition: ReturnType<typeof trialCompetition>, world: World) {
  const view = championshipOf(competition, [...world.matches.values()], world.events, [])
  const next = reconcile(competition, [...world.matches.values()], world.events, view)
  for (const match of [...next.create, ...next.repair, ...next.shelve, ...next.unshelve])
    world.matches.set(match.id, match)
  return championshipOf(competition, [...world.matches.values()], world.events, [])
}

/** The better seed (lower team number) wins by one. */
function playFavourite(world: World, match: Match): void {
  const winner = match.homeTeamId < match.awayTeamId ? match.homeTeamId : match.awayTeamId
  log(world, match, { type: 'goal', teamId: winner })
  world.matches.set(match.id, { ...match, status: 'finished' })
}

function open(world: World): Match[] {
  return [...world.matches.values()].filter(
    (match) => match.status === 'scheduled' && !isPlayed(match, world.events.get(match.id) ?? []),
  )
}

function stagesOf(preset: Parameters<typeof presetFor>[0], teams: number): Stage[] {
  const fit = presetFor(preset, teams, names)
  if (!fit.fits) throw new Error(preset)
  return fit.stages
}

describe('a Swiss stage', () => {
  it('pairs one round at a time, never twice the same game, and freezes a played round', () => {
    const competition = trialCompetition(stagesOf('swiss', 8), 8)
    const world: World = { matches: new Map(), events: new Map() }
    let view = sync(competition, world)
    expect(open(world)).toHaveLength(4)
    const seen = new Set<string>()
    for (let round = 1; round <= 4; round++) {
      const games = open(world)
      expect(games, `round ${String(round)}`).toHaveLength(4)
      for (const match of games) {
        const key = [match.homeTeamId, match.awayTeamId].sort().join('-')
        expect(seen.has(key), `a rematch in round ${String(round)}`).toBe(false)
        seen.add(key)
      }
      const [first, ...rest] = games
      if (first) playFavourite(world, first)
      sync(competition, world)
      /* One game played: the round is frozen, and the next round waits. */
      expect(open(world)).toHaveLength(3)
      for (const match of rest) playFavourite(world, match)
      view = sync(competition, world)
    }
    expect(view.champion).toBe(TeamId.parse('t01'))
    const row = view.stages[0]?.tables[0]?.rows[0]
    expect(row?.won).toBe(4)
  })

  it('gives a bye to the lowest team without one, counted as a win', () => {
    const competition = trialCompetition(stagesOf('swiss', 7), 7)
    const world: World = { matches: new Map(), events: new Map() }
    const view = sync(competition, world)
    expect(open(world)).toHaveLength(3)
    const bye = view.stages[0]?.byes[0]
    expect(bye).toBe(TeamId.parse('t07'))
    const row = view.stages[0]?.tables[0]?.rows.find((entry) => entry.teamId === bye)
    expect(row).toMatchObject({ byes: 1, points: 3, played: 0 })
  })

  it('reads the points of everyone a team played', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => TeamId.parse(id))
    if (!a || !b || !c) throw new Error('teams')
    const context = { kind: 'competition', competitionId: 'c', stageId: 's', round: 1 }
    const games = [
      { home: a, away: c, result: { home: 1, away: 0 } },
      { home: b, away: c, result: { home: 1, away: 0 } },
      { home: c, away: a, result: { home: 1, away: 0 } },
    ].map(({ home, away, result }, index) => ({
      match: Match.parse({
        id: `g${String(index)}`,
        context,
        status: 'finished',
        homeTeamId: home,
        awayTeamId: away,
      }),
      result,
    }))
    const rows = tableOf([a, b, c], games, {
      points: { win: 3, draw: 1, loss: 0 },
      tiebreakers: ['opponentsPoints'],
    })
    /* All on 3 points: c faced a twice and b (9), a faced c twice (6), b faced c once (3). */
    expect(rows.map((row) => row.teamId)).toEqual([c, a, b])
  })
})

describe('a double elimination', () => {
  it('drops each loser into the lower bracket and ends after a second defeat', () => {
    const competition = trialCompetition(stagesOf('doubleElimination', 8), 8)
    const world: World = { matches: new Map(), events: new Map() }
    let view = sync(competition, world)
    for (let step = 0; step < 40 && view.champion === undefined; step++) {
      for (const match of open(world)) playFavourite(world, match)
      view = sync(competition, world)
    }
    const state = view.stages[0]
    expect(state?.bracket.flat()).toHaveLength(7)
    expect(state?.lower.map((round) => round.length)).toEqual([2, 2, 1, 1])
    /* The favourite wins the grand final at once: no replay. */
    expect(state?.grandFinal).toHaveLength(1)
    expect(view.champion).toBe(TeamId.parse('t01'))
    expect([...world.matches.values()]).toHaveLength(7 + 6 + 1)
  })

  it('replays the grand final when the lower-bracket team wins it', () => {
    const competition = trialCompetition(stagesOf('doubleElimination', 4), 4)
    const world: World = { matches: new Map(), events: new Map() }
    let view = sync(competition, world)
    for (let step = 0; step < 20 && view.champion === undefined; step++) {
      for (const match of open(world)) {
        const isFinal = match.context.kind === 'competition' && match.context.bracket === 'final'
        if (isFinal && match.context.kind === 'competition' && match.context.round === 1) {
          log(world, match, { type: 'goal', teamId: match.awayTeamId })
          world.matches.set(match.id, { ...match, status: 'finished' })
        } else playFavourite(world, match)
      }
      view = sync(competition, world)
    }
    expect(view.stages[0]?.grandFinal).toHaveLength(2)
    expect(view.champion).toBe(TeamId.parse('t01'))
  })

  it('passes byes through both brackets with an odd number of teams', () => {
    const run = simulateChampionship(trialCompetition(stagesOf('doubleElimination', 5), 5), {
      seed: 5,
      disrupt: false,
    })
    expect(run.violations).toEqual([])
    expect(run.view.champion).toBeDefined()
  })
})

describe('groups that play the other group', () => {
  it('pairs every team of group A with every team of group B, and nobody of its own', () => {
    const competition = trialCompetition(stagesOf('nordeste', 8), 8)
    const world: World = { matches: new Map(), events: new Map() }
    const view = sync(competition, world)
    const [a, b] = view.stages[0]?.tables.map((table) => new Set(table.teamIds)) ?? []
    const games = [...world.matches.values()]
    expect(games).toHaveLength(16)
    for (const match of games) {
      expect(a?.has(match.homeTeamId)).not.toBe(a?.has(match.awayTeamId))
      expect(b?.has(match.homeTeamId)).not.toBe(b?.has(match.awayTeamId))
    }
    const [first] = games
    if (first) playFavourite(world, first)
    const after = sync(competition, world)
    /* Each table counts its own team's side of the game. */
    const played = after.stages[0]?.tables.map((table) =>
      table.rows.reduce((sum, row) => sum + row.played, 0),
    )
    expect(played).toEqual([1, 1])
  })
})

describe('an abandoned game', () => {
  const competition = trialCompetition(stagesOf('league', 4), 4)

  function abandoned(decision: string) {
    const world: World = { matches: new Map(), events: new Map() }
    sync(competition, world)
    const [match] = [...world.matches.values()]
    if (!match) throw new Error('match')
    log(world, match, { type: 'goal', teamId: match.homeTeamId })
    world.matches.set(match.id, { ...match, status: 'finished' })
    log(world, match, { type: 'abandoned', decision: 'pending' })
    if (decision !== 'pending') log(world, match, { type: 'abandoned', decision })
    const view = sync(competition, world)
    return { world, view, match }
  }

  it('gives no result while the decision is pending', () => {
    const { view, match, world } = abandoned('pending')
    expect(view.outcomes.get(match.id)).toBeUndefined()
    expect(goalsCount(match, world.events.get(match.id) ?? [])).toBe(false)
  })

  it('lets the score stand, or awards the W.O. score', () => {
    const stands = abandoned('stands')
    expect(stands.view.outcomes.get(stands.match.id)).toEqual({ home: 1, away: 0 })
    const awarded = abandoned('awardAway')
    expect(awarded.view.outcomes.get(awarded.match.id)).toMatchObject({ home: 0, away: 3 })
  })

  it('is replayed as a new game for the same fixture', () => {
    const { world, match } = abandoned('replay')
    const again = [...world.matches.values()].filter(
      (row) =>
        row.context.kind === 'competition' &&
        match.context.kind === 'competition' &&
        row.context.fixture === match.context.fixture,
    )
    expect(again).toHaveLength(2)
    expect(again.find((row) => row.id !== match.id)?.status).toBe('scheduled')
  })
})

describe('format changes inside a championship', () => {
  it('adds a final four halfway through a league without touching a played game', () => {
    const run = simulateChampionship(trialCompetition(stagesOf('league', 6), 6), {
      seed: 3,
      disrupt: true,
      change: (stages) => [
        ...stages,
        {
          id: StageId.parse('ff'),
          name: 'Final four',
          kind: 'knockout',
          entries: [{ kind: 'table', stageId: StageId.parse('liga'), from: 1, to: 4 }],
          seeding: { kind: 'order' },
          walkover: { goals: 3 },
          tie: { legs: 1, level: 'penalties' },
          final: { legs: 1, level: 'penalties' },
          thirdPlace: false,
        },
      ],
    })
    expect(run.changed).toBe(true)
    expect(run.violations).toEqual([])
    expect(run.view.stages).toHaveLength(2)
    expect(run.view.champion).toBeDefined()
  })
})
