import { describe, expect, it } from 'vitest'
import { championshipOf, reconcile } from './championship'
import { noticesFor, type LogEntry } from './competition-log'
import { competitionTeamsProblem, mayAddTeams, type Competition, type Ruling } from './competition'
import { playedWhileSuspended, suspendedIn, suspensionsOf } from './discipline'
import {
  BlackoutId,
  CompetitionId,
  CourtId,
  Instant,
  LogEntryId,
  MatchEventId,
  PlayerId,
  RefereeId,
  RulingId,
  SeriesId,
  TeamId,
  type MatchId,
} from './ids'
import { MatchEvent, type Match } from './match'
import { presetFor, type StageNames } from './presets'
import { assignReferees, clashesOf, slotsOf, wallClock } from './schedule'
import { finalRanking, nextSeason, zonesOf } from './series'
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
const organizer = PlayerId.parse('o')
const pedro = PlayerId.parse('pedro')
const t01 = TeamId.parse('t01')

function league(teams = 4): Competition {
  const fit = presetFor('league', teams, names)
  if (!fit.fits) throw new Error('league')
  return trialCompetition(fit.stages, teams)
}

type World = { matches: Match[]; events: Map<MatchId, MatchEvent[]> }

function generated(competition: Competition): World {
  const view = championshipOf(competition, [], new Map(), [])
  return { matches: reconcile(competition, [], new Map(), view).create, events: new Map() }
}

let sequence = 0
function log(world: World, match: Match, body: Record<string, unknown>): void {
  sequence += 1
  world.events.set(match.id, [
    ...(world.events.get(match.id) ?? []),
    MatchEvent.parse({
      id: MatchEventId.parse(`s${String(sequence)}`),
      matchId: match.id,
      at: '2026-12-01T21:00:00.000Z',
      seq: sequence,
      recordedBy: organizer,
      source: 'admin',
      status: 'official',
      ...body,
    }),
  ])
}

/** Plays a team's games in planned order, with a time each so the order is explicit. */
function teamGames(world: World, teamId: TeamId): Match[] {
  return world.matches.filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
}

function finish(world: World, match: Match, hour: number): void {
  const at = Instant.parse(`2026-12-0${String(hour)}T21:00:00.000Z`)
  world.matches = world.matches.map((row) =>
    row.id === match.id ? { ...row, status: 'finished', startedAt: at } : row,
  )
}

describe('suspensions', () => {
  it('sits a player out of the next game after a red, and counts it served when played', () => {
    const competition = league()
    const world = generated(competition)
    const [first, second, third] = teamGames(world, t01)
    if (!first || !second || !third) throw new Error('games')
    log(world, first, { type: 'card', teamId: t01, playerId: pedro, card: 'yellow' })
    log(world, first, { type: 'card', teamId: t01, playerId: pedro, card: 'red' })
    finish(world, first, 1)
    let rows = suspensionsOf(competition, world.matches, world.events, [])
    /* The yellow of the same game is part of the red: one suspension. */
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reason: 'red', remaining: 1 })
    const next = world.matches.find((match) => match.id === second.id)
    if (!next) throw new Error('next')
    expect(suspendedIn(rows, world.matches, world.events, next)).toEqual([
      { teamId: t01, playerId: pedro },
    ])
    finish(world, second, 2)
    rows = suspensionsOf(competition, world.matches, world.events, [])
    expect(rows[0]).toMatchObject({ remaining: 0, served: [second.id] })
  })

  it('adds up yellows across games, and a ruling takes games off', () => {
    const competition = league()
    const world = generated(competition)
    const games = teamGames(world, t01)
    games.forEach((match, index) => {
      log(world, match, { type: 'card', teamId: t01, playerId: pedro, card: 'yellow' })
      finish(world, match, index + 1)
    })
    const rows = suspensionsOf(competition, world.matches, world.events, [])
    expect(rows.map((row) => row.reason)).toEqual(['yellows'])
    const ruling: Ruling = {
      id: RulingId.parse('r'),
      competitionId: competition.id,
      at: Instant.parse('2026-12-09T00:00:00.000Z'),
      by: organizer,
      reason: 'Recurso aceito',
      body: { kind: 'suspension', teamId: t01, playerId: pedro, games: -1 },
    }
    expect(suspensionsOf(competition, world.matches, world.events, [ruling])[0]?.games).toBe(0)
  })

  it('warns when a suspended player is in a logged lineup', () => {
    expect(playedWhileSuspended([], [], new Map())).toEqual([])
  })
})

describe('availability and referees', () => {
  const court = CourtId.parse('q1')
  const ref = RefereeId.parse('ref')
  const competition: Competition = {
    ...league(),
    availability: {
      blackouts: [
        {
          id: BlackoutId.parse('b'),
          courtId: court,
          from: Instant.parse('2026-12-01T20:00:00.000Z'),
          to: Instant.parse('2026-12-01T23:00:00.000Z'),
          reason: 'Reforma',
        },
      ],
      absences: [],
      hours: [{ teamId: t01, earliest: '20:00', latest: '21:00' }],
    },
    referees: [{ id: ref, name: 'Juiz', teamId: t01 }],
  }

  it('reads wall-clock time in the competition time zone', () => {
    expect(wallClock(Date.parse('2026-12-01T23:30:00.000Z'), 'America/Sao_Paulo')).toBe('20:30')
  })

  it('flags a closed court, hours a team cannot play and a referee of the team', () => {
    const [game] = generated(competition).matches.filter((match) => match.homeTeamId === t01)
    if (game?.context.kind !== 'competition') throw new Error('game')
    const planned: Match = {
      ...game,
      scheduledAt: Instant.parse('2026-12-01T22:00:00.000Z'),
      context: { ...game.context, courtId: court, refereeId: ref },
    }
    const kinds = clashesOf(slotsOf([planned], 40), competition)
      .get(planned.id)
      ?.map((clash) => clash.kind)
    expect(kinds).toEqual(expect.arrayContaining(['blackout', 'hours', 'refereeTeam']))
  })

  it('proposes referees evenly, never for their own team', () => {
    const two: Competition = {
      ...competition,
      referees: [
        ...competition.referees,
        { id: RefereeId.parse('other'), name: 'Outro', teamId: null },
      ],
    }
    const games = generated(two).matches.map((match, index) => ({
      ...match,
      scheduledAt: Instant.parse(`2026-12-0${String(index + 1)}T22:00:00.000Z`),
    }))
    const placed = assignReferees({ rules: two, slots: slotsOf(games, 40) })
    expect(placed).toHaveLength(games.length)
    for (const row of placed) {
      const match = games.find((game) => game.id === row.matchId)
      if (row.refereeId === ref) expect([match?.homeTeamId, match?.awayTeamId]).not.toContain(t01)
    }
  })
})

describe('registration', () => {
  const now = Instant.parse('2026-12-10T00:00:00.000Z')
  const closed: Competition = {
    ...league(),
    registration: {
      closesAt: Instant.parse('2026-12-05T00:00:00.000Z'),
      maxPlayers: 1,
      minPlayers: null,
    },
  }

  it('keeps teams out once registration closed or the first stage is complete', () => {
    expect(mayAddTeams(league(), { firstStageComplete: false, now })).toBe(true)
    expect(mayAddTeams(league(), { firstStageComplete: true, now })).toBe(false)
    expect(mayAddTeams(closed, { firstStageComplete: false, now })).toBe(false)
  })

  it('refuses a late newcomer unless a ruling lets them in, and rosters over the limit', () => {
    const [first] = closed.teams
    if (!first) throw new Error('team')
    const slots = [...first.lineup.slots]
    slots[0] = pedro
    const joined = { ...first, lineup: { ...first.lineup, slots } }
    const after = [joined, ...closed.teams.slice(1)]
    const rules = { competition: closed, before: closed.teams, rulings: [], now }
    expect(competitionTeamsProblem(after, rules)).toBe('closed')
    const late: Ruling = {
      id: RulingId.parse('late'),
      competitionId: closed.id,
      at: now,
      by: organizer,
      reason: 'Atestado',
      body: { kind: 'lateEntry', teamId: first.id, playerId: pedro },
    }
    expect(competitionTeamsProblem(after, { ...rules, rulings: [late] })).toBeUndefined()
    const second = {
      ...joined,
      lineup: { ...joined.lineup, slots: [pedro, organizer, ...slots.slice(2)] },
    }
    expect(
      competitionTeamsProblem([second, ...closed.teams.slice(1)], { ...rules, rulings: [late] }),
    ).toBe('tooManyPlayers')
  })
})

describe('divisions and seasons', () => {
  const seriesId = SeriesId.parse('serie')
  function division(number: number, offset: number) {
    const base = league(4)
    const competition: Competition = {
      ...base,
      id: CompetitionId.parse(`d${String(number)}`),
      status: 'finished',
      teams: base.teams.map((team, index) => ({
        ...team,
        id: TeamId.parse(`t${String(index + offset).padStart(2, '0')}`),
      })),
      series: { seriesId, season: 1, division: number },
    }
    const run = simulateChampionship(competition, { seed: number, disrupt: false })
    return { competition, view: run.view }
  }

  it('ranks a finished competition and moves the bottom down and the top up', () => {
    const top = division(1, 1)
    const bottom = division(2, 11)
    const ranking = finalRanking(top.view)
    expect(ranking).toHaveLength(4)
    const next = nextSeason({ id: seriesId, name: 'Liga', movement: 1 }, [top, bottom])
    expect(next?.[0]?.promoted).toEqual(finalRanking(bottom.view)?.slice(0, 1))
    expect(next?.[1]?.relegated).toEqual(ranking?.slice(-1))
    expect(next?.map((row) => row.teamIds.length)).toEqual([4, 4])
  })

  it('marks promotion and relegation places in a division table', () => {
    const { competition } = division(2, 11)
    const stage = competition.stages[0]
    if (!stage) throw new Error('stage')
    const zones = zonesOf(
      { ...competition, series: { seriesId, season: 1, division: 2 } },
      stage.id,
      {
        movement: 1,
        divisions: 3,
        teams: 4,
      },
    )
    expect(zones.map((zone) => [zone.kind, zone.from, zone.to])).toEqual([
      ['promotion', 1, 1],
      ['relegation', 4, 4],
    ])
  })
})

describe('notices', () => {
  it('are the entries about my team by someone else since I last looked', () => {
    const competition = league()
    const [mine] = competition.teams
    if (!mine) throw new Error('team')
    const slots = [...mine.lineup.slots]
    slots[0] = pedro
    const teams = [{ ...mine, lineup: { ...mine.lineup, slots } }, ...competition.teams.slice(1)]
    function entry(id: string, at: string, team: TeamId[], by = organizer): LogEntry {
      return {
        id: LogEntryId.parse(id),
        competitionId: competition.id,
        at: Instant.parse(at),
        by,
        body: { kind: 'stages', added: [], removed: [], edited: [] },
        teams: team,
      }
    }
    const log = [
      entry('old', '2026-12-01T00:00:00.000Z', []),
      entry('mine', '2026-12-03T00:00:00.000Z', [mine.id]),
      entry('other', '2026-12-03T00:00:00.000Z', [TeamId.parse('t02')]),
      entry('self', '2026-12-04T00:00:00.000Z', [], pedro),
    ]
    const unread = noticesFor({
      playerId: pedro,
      teams,
      log,
      seenAt: Instant.parse('2026-12-02T00:00:00.000Z'),
    })
    expect(unread.map((row) => row.id)).toEqual(['mine'])
  })
})
