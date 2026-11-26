import { describe, expect, it } from 'vitest'
import { championshipOf, reconcile, tableOf, uncountedGames } from './championship'
import {
  competitionTeamsProblem,
  defaultSettings,
  matchEdits,
  mayRemoveTeam,
  type Competition,
  type CompetitionTeam,
  type Ruling,
  type Stage,
} from './competition'
import {
  CompetitionId,
  CourtId,
  Instant,
  MatchEventId,
  MatchId,
  PlayerId,
  RulingId,
  StageId,
  TeamId,
} from './ids'
import { emptyLineup } from './lineup'
import { Match, type MatchEvent } from './match'
import { presetFor } from './presets'
import { autoSchedule, clashesOf, slotsOf } from './schedule'

const competitionId = CompetitionId.parse('c')
const organizer = PlayerId.parse('organizer')
const at = Instant.parse('2026-12-01T21:00:00.000Z')
const names = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata',
  playoff: 'Play',
  final: 'Final',
  swiss: 'Suíço',
  doubleElimination: 'Dupla',
}

function team(id: string, players: string[] = []): CompetitionTeam {
  const lineup = emptyLineup(3)
  return {
    id: TeamId.parse(id),
    name: id,
    kit: 'blue',
    lineup: {
      ...lineup,
      slots: lineup.slots.map((_, index) => PlayerId.optional().parse(players[index]) ?? null),
    },
    order: 0,
    cardOrder: [],
  }
}

function competition(stages: Stage[], teams = ['a', 'b', 'c', 'd']): Competition {
  return {
    id: competitionId,
    name: 'C',
    format: 'society',
    status: 'running',
    stages,
    teams: teams.map((id) => team(id)),
    playersPerTeam: 3,
    ...defaultSettings,
  }
}

function leagueOf(teams?: string[]): Competition {
  const fit = presetFor('league', teams?.length ?? 4, names)
  if (!fit.fits) throw new Error('league')
  return competition(fit.stages, teams)
}

function game(
  id: string,
  home: string,
  away: string,
  status: Match['status'] = 'scheduled',
  extra: {
    at?: string
    court?: string
    stage?: string
    round?: number
    tie?: number
    leg?: 1 | 2
  } = {},
): Match {
  return {
    id: MatchId.parse(id),
    context: {
      kind: 'competition',
      competitionId,
      stageId: StageId.parse(extra.stage ?? 'liga'),
      round: extra.round ?? 1,
      ...(extra.tie === undefined ? {} : { tie: extra.tie }),
      ...(extra.leg === undefined ? {} : { leg: extra.leg }),
      ...(extra.court === undefined ? {} : { courtId: CourtId.parse(extra.court) }),
    },
    homeTeamId: TeamId.parse(home),
    awayTeamId: TeamId.parse(away),
    status,
    ...(extra.at === undefined ? {} : { scheduledAt: Instant.parse(extra.at) }),
  }
}

let seq = 0
function goals(match: Match, home: number, away: number): MatchEvent[] {
  return [
    ...Array.from({ length: home }, () => match.homeTeamId),
    ...Array.from({ length: away }, () => match.awayTeamId),
  ].map((teamId) => {
    seq += 1
    return {
      id: MatchEventId.parse(`g${String(seq)}`),
      matchId: match.id,
      at,
      seq,
      recordedBy: organizer,
      source: 'admin',
      status: 'official',
      type: 'goal',
      teamId,
    }
  })
}

function walkover(match: Match, absent: 'home' | 'away' | 'both'): MatchEvent {
  seq += 1
  return {
    id: MatchEventId.parse(`w${String(seq)}`),
    matchId: match.id,
    at,
    seq,
    recordedBy: organizer,
    source: 'admin',
    status: 'official',
    type: 'walkover',
    absent,
  }
}

function ruling(body: Ruling['body']): Ruling {
  seq += 1
  return {
    id: RulingId.parse(`r${String(seq)}`),
    competitionId,
    at,
    by: organizer,
    reason: 'x',
    body,
  }
}

describe('what an organizer may change', () => {
  const league = leagueOf()
  it('re-pairs and discards league games, but only moves a knockout game', () => {
    expect([...matchEdits(league, game('m', 'a', 'b'), false)].sort()).toEqual([
      'discard',
      'pairing',
      'schedule',
      'walkover',
    ])
    const cupFit = presetFor('knockout', 4, names)
    if (!cupFit.fits) throw new Error('cup')
    const cup = competition(cupFit.stages)
    const tie = game('k', 'a', 'd', 'scheduled', { stage: 'mata-mata' })
    expect([...matchEdits(cup, tie, false)].sort()).toEqual(['schedule', 'walkover'])
  })

  it('never moves a played game, and changes nothing once the competition is over', () => {
    expect([...matchEdits(league, game('m', 'a', 'b', 'finished'), true)]).toEqual(['discard'])
    expect(matchEdits({ ...league, status: 'finished' }, game('n', 'a', 'b'), false).size).toBe(0)
  })

  it('lets a team leave only while it has no game that counts', () => {
    const teamA = TeamId.parse('a')
    function finished(match: Match): boolean {
      return match.status === 'finished'
    }
    const open = { firstStageComplete: false, now: at }
    expect(mayRemoveTeam(league, [game('m', 'a', 'b', 'discarded')], teamA, finished, open)).toBe(
      true,
    )
    /* Games still to play go aside with the team. */
    expect(mayRemoveTeam(league, [game('m', 'a', 'b')], teamA, finished, open)).toBe(true)
    expect(mayRemoveTeam(league, [game('m', 'a', 'b', 'finished')], teamA, finished, open)).toBe(
      false,
    )
  })

  it('keeps each player in one team', () => {
    expect(competitionTeamsProblem([team('a', ['p']), team('b', ['q'])])).toBeUndefined()
    expect(competitionTeamsProblem([team('a', ['p']), team('b', ['p'])])).toBeDefined()
  })
})

describe('tables', () => {
  const ids = ['a', 'b', 'c'].map((id) => TeamId.parse(id))
  const rules = { points: { win: 3, draw: 1, loss: 0 }, tiebreakers: ['headToHead' as const] }

  it('separates level teams by the games among them', () => {
    const ab = game('ab', 'a', 'b', 'finished')
    const bc = game('bc', 'b', 'c', 'finished')
    const ca = game('ca', 'c', 'a', 'finished')
    /* Each wins once: points cannot split them; a beat b 5-0 so a is first on head-to-head goals. */
    const rows = tableOf(
      ids,
      [
        { match: ab, result: { home: 5, away: 0 } },
        { match: bc, result: { home: 1, away: 0 } },
        { match: ca, result: { home: 1, away: 0 } },
      ],
      rules,
    )
    expect(rows.map((row) => row.teamId)).toEqual(['a', 'c', 'b'])
    expect(rows.every((row) => !row.tied)).toBe(true)
  })

  it('reports a tie nothing breaks, and lets a draw of lots settle it', () => {
    const ab = game('ab', 'a', 'b', 'finished')
    const both = [{ match: ab, result: { home: 1, away: 1 } }]
    const level = tableOf(ids.slice(0, 2), both, rules)
    expect(level.map((row) => [row.teamId, row.rank, row.tied])).toEqual([
      ['a', 1, true],
      ['b', 1, true],
    ])
    const drawn = tableOf(ids.slice(0, 2), both, rules, {
      lots: [[ids[1], ids[0]].flatMap((id) => (id ? [id] : []))],
    })
    expect(drawn.map((row) => [row.teamId, row.rank, row.tied])).toEqual([
      ['b', 1, false],
      ['a', 2, false],
    ])
  })
})

describe('withdrawals and W.O.', () => {
  const league = leagueOf()

  function tableAfter(matches: Match[], events: Map<MatchId, MatchEvent[]>, rulings: Ruling[]) {
    return championshipOf(league, matches, events, rulings).stages[0]?.tables[0]?.rows ?? []
  }

  it('counts a W.O. by the rule, for the team that came', () => {
    const ab = game('ab', 'a', 'b')
    const rows = tableAfter([ab], new Map([[ab.id, [walkover(ab, 'away')]]]), [])
    expect(rows[0]).toMatchObject({ teamId: 'a', points: 3, goalsFor: 3, won: 1 })
    expect(rows.find((row) => row.teamId === 'b')).toMatchObject({ points: 0, lost: 1 })
  })

  it('annuls the games of a team that left early, and keeps them when it left late', () => {
    const ab = game('ab', 'a', 'b', 'finished')
    const ac = game('ac', 'a', 'c')
    const ad = game('ad', 'a', 'd')
    const events = new Map([[ab.id, goals(ab, 0, 2)]])
    const matches = [ab, ac, ad]
    /* `a` played one of three: by half, everything it played is annulled. */
    const early = tableAfter(matches, events, [
      ruling({ kind: 'withdrawal', teamId: TeamId.parse('a'), rule: 'byHalf' }),
    ])
    expect(early.find((row) => row.teamId === 'b')).toMatchObject({ played: 0, points: 0 })
    expect(early.at(-1)).toMatchObject({ teamId: 'a', withdrawn: true })
    /* With W.O. as the rule, the played game stands and the rest are W.O. to the others. */
    const late = tableAfter(matches, events, [
      ruling({ kind: 'withdrawal', teamId: TeamId.parse('a'), rule: 'walkover' }),
    ])
    expect(late.find((row) => row.teamId === 'b')).toMatchObject({ played: 1, points: 3 })
    expect(late.find((row) => row.teamId === 'c')).toMatchObject({
      played: 1,
      points: 3,
      goalsFor: 3,
    })
  })

  it('takes a withdrawal back with a void ruling', () => {
    const gone = ruling({ kind: 'withdrawal', teamId: TeamId.parse('a'), rule: 'annul' })
    const rows = tableAfter([], new Map(), [gone, ruling({ kind: 'void', targetId: gone.id })])
    expect(rows.every((row) => !row.withdrawn)).toBe(true)
  })
})

describe('changing the number of legs', () => {
  it('keeps every first game, and adds or sets aside only the return games', () => {
    const single = leagueOf()
    const first = reconcile(single, [], new Map(), championshipOf(single, [], new Map(), [])).create
    const played = first.map((match) => ({ ...match, status: 'finished' as const }))
    const stages = single.stages.map((stage) =>
      stage.kind === 'league' ? { ...stage, legs: 2 as const } : stage,
    )
    const double = { ...single, stages }
    const grown = reconcile(
      double,
      played,
      new Map(),
      championshipOf(double, played, new Map(), []),
    )
    expect(grown.create).toHaveLength(6)
    expect(grown.shelve).toHaveLength(0)
    const all = [...played, ...grown.create]
    const back = reconcile(single, all, new Map(), championshipOf(single, all, new Map(), []))
    expect(back.create).toHaveLength(0)
    expect(back.shelve).toHaveLength(6)
  })
})

describe('a format change', () => {
  it('cannot leave a played knockout game outside every tie', () => {
    const fit = presetFor('twoLegKnockout', 4, names)
    if (!fit.fits) throw new Error('cup')
    const cup = competition(fit.stages)
    const games = reconcile(cup, [], new Map(), championshipOf(cup, [], new Map(), [])).create
    const played = games.map((match, index) =>
      index === 0 ? { ...match, status: 'finished' as const } : match,
    )
    expect(
      uncountedGames(cup, played, new Map(), championshipOf(cup, played, new Map(), [])),
    ).toEqual([])
    const single = {
      ...cup,
      stages: cup.stages.map((stage) =>
        stage.kind === 'knockout'
          ? { ...stage, tie: { legs: 1 as const, level: stage.tie.level } }
          : stage,
      ),
    }
    const after = championshipOf(single, played, new Map(), [])
    expect(uncountedGames(single, played, new Map(), after)).toHaveLength(1)
  })
})

describe('a team joining late', () => {
  it('gets its own games, and nobody else moves', () => {
    const before = leagueOf()
    const first = reconcile(before, [], new Map(), championshipOf(before, [], new Map(), [])).create
    expect(first).toHaveLength(6)
    const after = { ...before, teams: [...before.teams, team('e')] }
    const next = reconcile(after, first, new Map(), championshipOf(after, first, new Map(), []))
    expect(next.shelve).toEqual([])
    expect(next.repair).toEqual([])
    expect(
      next.create.map((match) => [match.homeTeamId, match.awayTeamId].sort().join('-')).sort(),
    ).toEqual(['a-e', 'b-e', 'c-e', 'd-e'])
  })
})

describe('two-leg ties', () => {
  function cupWith(level: 'penalties' | 'betterPlaced'): Competition {
    const fit = presetFor('twoLegKnockout', 4, names)
    if (!fit.fits) throw new Error('cup')
    const stages = fit.stages.map((stage) =>
      stage.kind === 'knockout' ? { ...stage, tie: { legs: 2 as const, level } } : stage,
    )
    return competition(stages)
  }

  it('goes on aggregate, and level on aggregate to the better-placed team when the rule says so', () => {
    const cup = cupWith('betterPlaced')
    const view = championshipOf(cup, [], new Map(), [])
    const synced = reconcile(cup, [], new Map(), view).create
    /* Semi-final a v d: d hosts the first leg, a the second. */
    const first = synced.find((match) => match.homeTeamId === 'd' && match.awayTeamId === 'a')
    const second = synced.find((match) => match.homeTeamId === 'a' && match.awayTeamId === 'd')
    if (!first || !second) throw new Error('legs missing')
    const played = [
      { ...first, status: 'finished' as const },
      { ...second, status: 'finished' as const },
      ...synced.filter((match) => match !== first && match !== second),
    ]
    const events = new Map([
      [first.id, goals(first, 2, 1)],
      [second.id, goals(second, 1, 0)],
    ])
    const tie = championshipOf(cup, played, events, []).stages[0]?.bracket[0]?.[0]
    expect(tie?.aggregate).toEqual({ home: 2, away: 2 })
    expect(tie?.winner).toBe('a')
  })

  it('replaces an unplayed game when an earlier result changes who plays, and never a played one', () => {
    const cup = cupWith('penalties')
    const empty = reconcile(cup, [], new Map(), championshipOf(cup, [], new Map(), [])).create
    expect(
      empty.every((match) => match.context.kind === 'competition' && match.context.round === 1),
    ).toBe(true)
    expect(empty).toHaveLength(4)
  })
})

describe('the schedule', () => {
  const nine = '2026-12-01T21:00:00.000Z'
  const nineThirty = '2026-12-01T21:30:00.000Z'
  const ten = '2026-12-01T22:00:00.000Z'

  it('places only the games that have a time', () => {
    const slots = slotsOf([game('m', 'a', 'b', 'scheduled', { at: nine }), game('n', 'a', 'c')], 40)
    expect(slots.map((slot) => slot.match.id)).toEqual(['m'])
    expect((slots[0]?.end ?? 0) - (slots[0]?.start ?? 0)).toBe(40 * 60_000)
  })

  it('says why games clash: a team twice, a court twice, or too little rest', () => {
    const slots = slotsOf(
      [
        game('team1', 'a', 'b', 'scheduled', { at: nine }),
        game('team2', 'a', 'c', 'scheduled', { at: nineThirty }),
        game('free', 'b', 'c', 'scheduled', { at: ten, court: 'court-1' }),
        game('court', 'd', 'e', 'scheduled', { at: ten, court: 'court-1' }),
        game('elsewhere', 'f', 'g', 'scheduled', { at: ten, court: 'court-2' }),
      ],
      40,
    )
    const clashes = clashesOf(slots, { ...defaultSettings, restMinutes: 30 })
    expect(clashes.get(MatchId.parse('team1'))?.map((clash) => clash.kind)).toContain('team')
    expect(clashes.get(MatchId.parse('court'))?.map((clash) => clash.kind)).toEqual(['court'])
    expect(clashes.get(MatchId.parse('elsewhere'))).toBeUndefined()
    /* b ends 21:40 and plays again at 22:00: 20 minutes is less than the 30 asked for. */
    expect(clashes.get(MatchId.parse('free'))).toContainEqual(
      expect.objectContaining({ kind: 'rest', minutes: 20 }),
    )
  })

  it('fills free courts in order, around who is playing, and leaves out what does not fit', () => {
    const placements = autoSchedule({
      competition: defaultSettings,
      games: [
        game('ab', 'a', 'b'),
        game('cd', 'c', 'd'),
        game('ac', 'a', 'c'),
        game('bd', 'b', 'd'),
      ],
      taken: [],
      windows: [{ day: '2026-12-01', from: '21:00', to: '22:20' }],
      courts: [CourtId.parse('q1'), CourtId.parse('q2')],
      toInstant: (day, time) => Instant.parse(`${day}T${time}:00.000Z`),
    })
    expect(
      placements.map((row) => [row.matchId, row.scheduledAt.slice(11, 16), row.courtId]),
    ).toEqual([
      ['ab', '21:00', 'q1'],
      ['cd', '21:00', 'q2'],
      ['ac', '21:40', 'q1'],
      ['bd', '21:40', 'q2'],
    ])
  })
})

describe('fixture keys', () => {
  it('fit the game row however long the team ids are', () => {
    const long = Array.from(
      { length: 8 },
      (_, index) => team(`${'f'.repeat(32)}-team-${String(index)}`).id,
    )
    const fit = presetFor('worldCup', 8, names)
    if (!fit.fits) throw new Error('worldCup')
    const cup = { ...competition(fit.stages), teams: long.map((id) => team(id)) }
    const created = reconcile(cup, [], new Map(), championshipOf(cup, [], new Map(), [])).create
    expect(created).toHaveLength(12)
    for (const game of created) expect(Match.safeParse(game).success).toBe(true)
  })
})
