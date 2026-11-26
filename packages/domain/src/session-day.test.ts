import { describe, expect, it } from 'vitest'
import {
  Attributes,
  GroupId,
  Instant,
  Lineup,
  MatchEventId,
  MatchId,
  MatchMinute,
  PlayerId,
  SessionId,
  TallyId,
  TeamId,
  arrangeLineup,
  balanceTeams,
  bondOf,
  closenessOf,
  computeBonds,
  computeRecords,
  currentTallies,
  defaultTeamSize,
  detailValue,
  formationsFor,
  groupValue,
  knowEachOther,
  mayClaim,
  minuteAt,
  movePlayer,
  overallOf,
  participantsOf,
  proposeNextMatches,
  repeatMatch,
  reshapeLineup,
  rolesOf,
  sessionsWithLineups,
  setDetail,
  setGroup,
  setOverall,
  sharePlayer,
  sideNow,
  skillScore,
  squadOf,
  summarizeDay,
  tallyProblem,
  teamSetups,
  timelineOf,
  waitingOf,
  withoutAcquaintance,
  withoutPlayers,
  type BalancerPlayer,
  type GoalEvent,
  type Match,
  type MatchEvent,
  type SessionTally,
  type TeamSheet,
} from './index'

function p(name: string): PlayerId {
  return PlayerId.parse(name)
}
const blue = TeamId.parse('blue')
const orange = TeamId.parse('orange')
const green = TeamId.parse('green')
const admin = p('admin')
const sessionId = SessionId.parse('s1')
const start = Instant.parse('2026-11-19T21:00:00.000Z')

function people(outfield: number, keepers = 2): BalancerPlayer[] {
  return [
    ...Array.from({ length: keepers }, (_, index): BalancerPlayer => ({
      id: p(`gk${index}`),
      rating: 70 + index,
      position: 'goalkeeper',
    })),
    ...Array.from({ length: outfield }, (_, index): BalancerPlayer => ({
      id: p(`p${String(index).padStart(2, '0')}`),
      rating: 60 + ((index * 7) % 31),
      position: (['defender', 'midfielder', 'forward'] as const)[index % 3] ?? 'midfielder',
    })),
  ]
}

function lineup(slots: (string | null)[], bench: string[] = []): Lineup {
  return Lineup.parse({ formation: [slots.length - 1], slots, bench })
}

function sheet(id: TeamId, value: Lineup): TeamSheet {
  const kit = id === blue ? 'blue' : id === orange ? 'orange' : 'green'
  return { id, name: id, kit, lineup: value }
}

function played(id: string, home: TeamSheet, away: TeamSheet): Match {
  return {
    id: MatchId.parse(id),
    context: { kind: 'session', sessionId, sides: { home, away } },
    homeTeamId: home.id,
    awayTeamId: away.id,
    status: 'finished',
  }
}

let eventCount = 0
function base(match: Match) {
  eventCount += 1
  return {
    id: MatchEventId.parse(`e${eventCount}`),
    matchId: match.id,
    at: start,
    seq: eventCount,
    recordedBy: admin,
    source: 'admin' as const,
    status: 'official' as const,
  }
}

function goal(match: Match, teamId: TeamId, scorer?: string, minute?: number): GoalEvent {
  return {
    ...base(match),
    type: 'goal',
    teamId,
    ...(scorer === undefined ? {} : { scorerId: p(scorer) }),
    ...(minute === undefined ? {} : { minute: MatchMinute.parse(minute) }),
  }
}

function swap(match: Match, teamId: TeamId, outId: string, inId: string): MatchEvent {
  return {
    ...base(match),
    type: 'substitution',
    teamId,
    change: { kind: 'swap', outId: p(outId), inId: p(inId) },
  }
}

describe('who played', () => {
  const home = sheet(blue, lineup(['a', 'b', 'c'], ['d', 'e']))
  const away = sheet(orange, lineup(['x', 'y', 'z']))
  const match = played('m1', home, away)

  it('does not change when the teams are mixed afterwards', () => {
    const remixed = played('m2', sheet(blue, lineup(['x', 'y'])), sheet(orange, lineup(['a', 'b'])))
    const records = computeRecords([match, remixed], new Map([[match.id, [goal(match, blue)]]]))
    expect(records.get(p('a'))).toMatchObject({ games: 2, won: 1, drawn: 1 })
    expect(records.get(p('c'))).toMatchObject({ games: 1, won: 1 })
    expect(records.get(p('z'))).toMatchObject({ games: 1, lost: 1 })
  })

  it('counts the whole squad until substitutions are logged, then only who came in', () => {
    expect(participantsOf(match, []).home).toEqual(['a', 'b', 'c', 'd', 'e'])
    const events = [swap(match, blue, 'b', 'd')]
    expect(participantsOf(match, events).home).toEqual(['a', 'b', 'c', 'd'])
    expect(participantsOf(match, [...events, goal(match, blue, 'e')]).home).toContain('e')
  })

  it('follows substitutions, and forgets one that is undone', () => {
    const sub = swap(match, blue, 'b', 'd')
    expect(sideNow(match, [sub], 'home')?.lineup).toMatchObject({
      slots: ['a', 'd', 'c'],
      bench: ['e', 'b'],
    })
    const undo: MatchEvent = { ...base(match), type: 'void', targetId: sub.id }
    expect(sideNow(match, [sub, undo], 'home')?.lineup.slots).toEqual(['a', 'b', 'c'])
  })

  it('applies substitutions on top of a corrected lineup', () => {
    const fix: MatchEvent = {
      ...base(match),
      type: 'lineup',
      teamId: blue,
      lineup: lineup(['a', 'e', 'c'], ['b']),
    }
    const events = [fix, swap(match, blue, 'e', 'b')]
    expect(sideNow(match, events, 'home')?.lineup.slots).toEqual(['a', 'b', 'c'])
  })

  it('lets anyone at the session claim a goal only when no lineup was logged', () => {
    const claim = { playerId: p('w'), atSession: true }
    expect(mayClaim({ ...claim, scoringSide: [] })).toBe(true)
    expect(mayClaim({ ...claim, scoringSide: [p('a')] })).toBe(false)
    expect(mayClaim({ ...claim, scoringSide: [], atSession: false })).toBe(false)
  })
})

describe('minutes', () => {
  it('are read off the clock from 1, and unknown ones go last in entry order', () => {
    expect(minuteAt(start, start)).toBe(1)
    expect(minuteAt(start, Instant.parse('2026-11-19T21:07:30.000Z'))).toBe(8)
    const match = played('m', sheet(blue, lineup(['a', 'b'])), sheet(orange, lineup(['c', 'd'])))
    const first = goal(match, blue)
    const late = goal(match, blue, 'a', 9)
    const second = goal(match, blue)
    const early = goal(match, blue, 'a', 2)
    expect(timelineOf([first, late, second, early]).map((event) => event.id)).toEqual([
      early.id,
      late.id,
      first.id,
      second.id,
    ])
  })
})

describe('levels of detail', () => {
  const match = played('m1', sheet(blue, lineup(['a', 'b'])), sheet(orange, lineup(['c', 'd'])))
  function tally(total: number, scorers: [string, number][] = [], seq = 0): SessionTally {
    return {
      id: TallyId.parse(`t${seq}`),
      sessionId,
      at: start,
      seq,
      recordedBy: admin,
      totalGoals: total,
      scorers: scorers.map(([id, goals]) => ({ playerId: p(id), goals })),
    }
  }

  it('reads each level off what was recorded', () => {
    const none = new Map<MatchId, MatchEvent[]>()
    expect(summarizeDay([], none, undefined).detail).toBe('none')
    expect(summarizeDay([], none, tally(9))).toMatchObject({ detail: 'total', goals: 9 })
    expect(summarizeDay([], none, tally(9, [['a', 4]])).detail).toBe('scorers')
    const scoreOnly = new Map([[match.id, [goal(match, blue)]]])
    expect(summarizeDay([match], scoreOnly, undefined).detail).toBe('matches')
    const full = new Map([[match.id, [goal(match, blue, 'a', 3)]]])
    expect(summarizeDay([match], full, undefined).detail).toBe('full')
  })

  it('knows who played a day only when every match has its lineups', () => {
    const none = new Map<MatchId, MatchEvent[]>()
    expect(sessionsWithLineups([match], none)).toEqual(new Set([sessionId]))
    const empty = sheet(green, lineup([null, null]))
    const scoreOnly = played('m2', sheet(blue, lineup(['a', 'b'])), empty)
    expect(sessionsWithLineups([match, scoreOnly], none)).toEqual(new Set())
    expect(sessionsWithLineups([], none)).toEqual(new Set())
  })

  it('never counts a goal in both the tally and a match', () => {
    const events = new Map([[match.id, [goal(match, blue, 'a'), goal(match, blue, 'b')]]])
    const told = tally(7, [['a', 3]])
    const day = summarizeDay([match], events, told)
    expect(day.goals).toBe(7)
    expect(day.scorers.map((row) => [row.playerId, row.goals])).toEqual([
      ['a', 3],
      ['b', 1],
    ])
    const records = computeRecords([match], events, { tallies: new Map([[sessionId, told]]) })
    expect(records.get(p('a'))?.goals).toBe(3)
    expect(records.get(p('b'))?.goals).toBe(1)
  })

  it('does not count a discarded match', () => {
    const gone: Match = { ...match, status: 'discarded' }
    const events = new Map([[match.id, [goal(match, blue, 'a')]]])
    expect(summarizeDay([gone], events, undefined).goals).toBe(0)
    expect(computeRecords([gone], events).size).toBe(0)
  })

  it('keeps the latest tally, and refuses one that does not add up', () => {
    const current = currentTallies([tally(4, [], 1), tally(9, [], 2), tally(1, [], 0)])
    expect(current.get(sessionId)?.totalGoals).toBe(9)
    expect(tallyProblem(tally(2, [['a', 3]]))).toBeDefined()
    expect(tallyProblem(tally(3, [['a', 3]]))).toBeUndefined()
  })
})

describe('attributes', () => {
  it('starts simple and gains detail without changing the group', () => {
    let attributes = setGroup({}, 'pace', skillScore(80))
    expect(detailValue(attributes, 'pace', 'sprintSpeed')).toBe(80)
    attributes = setDetail(attributes, 'pace', 'acceleration', skillScore(80))
    expect(attributes.pace?.kind).toBe('detailed')
    expect(groupValue(attributes, 'pace')).toBe(80)
  })

  it('lands exactly on any group number from any shape', () => {
    const shaped = setDetail(
      setDetail(setGroup({}, 'shooting', skillScore(50)), 'shooting', 'finishing', skillScore(97)),
      'shooting',
      'penalties',
      skillScore(3),
    )
    for (let target = 0; target <= 100; target++) {
      const moved = setGroup(shaped, 'shooting', skillScore(target))
      expect(groupValue(moved, 'shooting')).toBe(target)
      expect(Attributes.safeParse(moved).success).toBe(true)
    }
  })

  it('lands on any overall and keeps the profile', () => {
    const fast = setGroup(setOverall({}, 'forward', skillScore(70)), 'pace', skillScore(95))
    for (const target of [0, 1, 44, 70, 83, 99, 100]) {
      const moved = setOverall(fast, 'forward', skillScore(target))
      expect(overallOf(moved, 'forward')).toBe(target)
    }
    const better = setOverall(fast, 'forward', skillScore(80))
    expect(groupValue(better, 'pace') ?? 0).toBeGreaterThan(groupValue(better, 'passing') ?? 100)
  })

  it('keeps unknown unknown, and goalkeeping apart', () => {
    expect(overallOf({}, 'forward')).toBeNull()
    expect(groupValue({}, 'pace')).toBeNull()
    const keeper = setOverall({}, 'goalkeeper', skillScore(91))
    expect(overallOf(keeper, 'goalkeeper')).toBe(91)
    expect(overallOf(keeper, 'defender')).toBeNull()
  })
})

describe('lineups', () => {
  it('has a role for every place of every offered formation', () => {
    for (let size = 2; size <= 11; size++) {
      for (const formation of formationsFor(size)) {
        expect(formation.reduce((sum, count) => sum + count, 1)).toBe(size)
        expect(rolesOf(formation)).toHaveLength(size)
      }
    }
    expect(rolesOf([3, 2, 1])).toEqual(['GK', 'LB', 'CB', 'RB', 'CM', 'CM', 'ST'])
  })

  it('never loses or repeats anyone while arranging and resizing', () => {
    for (let count = 0; count <= 20; count++) {
      for (let size = 2; size <= 11; size++) {
        const squad = people(count, count % 4)
        const value = arrangeLineup(squad, size)
        expect(Lineup.safeParse(value).success).toBe(true)
        expect(squadOf(value).sort()).toEqual(squad.map((player) => player.id).sort())
        /* Nobody sits on a bench while there is a free place. */
        if (value.bench.length > 0) expect(value.slots).not.toContain(null)
        for (const formation of formationsFor(Math.min(11, size + 1))) {
          expect(squadOf(reshapeLineup(value, formation)).sort()).toEqual(squadOf(value).sort())
        }
      }
    }
  })

  it('promotes the bench when a starter leaves', () => {
    const value = withoutPlayers(lineup(['a', 'b'], ['c']), new Set([p('b')]))
    expect(value).toMatchObject({ slots: ['a', 'c'], bench: [] })
  })
})

describe('team board', () => {
  const teams = [sheet(blue, lineup(['a', 'b'], ['c'])), sheet(orange, lineup(['x', 'y']))]
  function pick(id: string, teamId: TeamId | null) {
    return { playerId: p(id), teamId }
  }
  function slotsOf(board: TeamSheet[]) {
    return board.map((team) => team.lineup.slots)
  }

  it('trades places across teams, within a team, and with who waits', () => {
    expect(
      slotsOf(movePlayer(teams, pick('b', blue), { kind: 'player', pick: pick('x', orange) })),
    ).toEqual([
      ['a', 'x'],
      ['b', 'y'],
    ])
    const inside = movePlayer(teams, pick('c', blue), { kind: 'player', pick: pick('a', blue) })
    expect(inside[0]?.lineup).toMatchObject({ slots: ['c', 'b'], bench: ['a'] })
    const entered = movePlayer(teams, pick('w', null), { kind: 'player', pick: pick('y', orange) })
    expect(waitingOf(entered, ['a', 'w', 'y'].map(p))).toEqual(['y'])
  })

  it('moves to a team, promoting the bench behind', () => {
    const moved = movePlayer(teams, pick('b', blue), { kind: 'team', teamId: orange })
    expect(moved[0]?.lineup).toMatchObject({ slots: ['a', 'c'], bench: [] })
    expect(moved[1]?.lineup.bench).toEqual(['b'])
  })

  it('shares a goalkeeper, and refuses a player twice in one team', () => {
    const shared = sharePlayer(teams, p('a'), orange)
    expect(shared[1]?.lineup.bench).toEqual(['a'])
    expect(movePlayer(shared, pick('a', blue), { kind: 'team', teamId: orange })).toBe(shared)
    expect(movePlayer(shared, pick('x', orange), { kind: 'player', pick: pick('a', blue) })).toBe(
      shared,
    )
  })

  it('keeps every board valid under thousands of arbitrary moves', () => {
    const everyone = ['a', 'b', 'c', 'x', 'y', 'w', 'q'].map(p)
    let board = teams
    let state = 7
    function random(size: number): number {
      state = (state * 16_807) % 2_147_483_647
      return state % size
    }
    for (let step = 0; step < 5000; step++) {
      const playerId = everyone[random(everyone.length)] ?? admin
      const from = board.find((team) => squadOf(team.lineup).includes(playerId))
      const other = board[random(2)]
      if (!other) continue
      const members = squadOf(other.lineup)
      const onto = members[random(Math.max(1, members.length))]
      const options = [
        { kind: 'waiting' },
        { kind: 'team', teamId: other.id },
        { kind: 'bench', teamId: other.id },
        { kind: 'slot', teamId: other.id, index: random(2) },
        ...(onto === undefined
          ? []
          : [{ kind: 'player', pick: { playerId: onto, teamId: other.id } } as const]),
      ] as const
      const target = options[random(options.length)]
      if (!target) continue
      board = movePlayer(board, { playerId, teamId: from?.id ?? null }, target)
      const placed = board.flatMap((team) => squadOf(team.lineup))
      expect(new Set(placed).size, `step ${step}`).toBe(placed.length)
    }
  })
})

describe('setting up teams', () => {
  it('suggests one game for an exact count, and a rotation for the rest', () => {
    expect(teamSetups(14, 7).map((setup) => [setup.kind, setup.teamCount, setup.waiting])).toEqual([
      ['bench', 2, 0],
    ])
    expect(teamSetups(16, 7)).toEqual([
      { kind: 'bench', teamCount: 2, size: 7, bench: 2, waiting: 0 },
      { kind: 'rotation', teamCount: 2, size: 7, bench: 0, waiting: 2 },
    ])
    expect(teamSetups(20, 7)[1]).toMatchObject({ teamCount: 3, waiting: 0 })
    expect(teamSetups(13, 7)).toEqual([
      { kind: 'bench', teamCount: 2, size: 7, bench: 0, waiting: 0 },
    ])
    expect(teamSetups(3, 7)).toEqual([])
  })

  it('makes the last to confirm wait, but never a needed goalkeeper', () => {
    const [firstKeeper, secondKeeper, ...field] = people(14)
    if (!firstKeeper || !secondKeeper) throw new Error('keepers missing')
    const result = balanceTeams({
      players: [...field, firstKeeper, secondKeeper],
      teamCount: 2,
      teamSize: 7,
    })
    expect(result.waiting).toEqual(['p12', 'p13'])
    expect(result.teams.map((team) => team.goalkeepers)).toEqual([1, 1])
  })

  it('trades balance for friendship only as much as asked', () => {
    const players = people(12)
    const pairs = [
      [p('p00'), p('p04')],
      [p('p01'), p('p05')],
      [p('p02'), p('p03')],
    ] as const
    function apartWith(weight: number): number {
      const result = balanceTeams({
        players,
        teamCount: 2,
        prefer: pairs.map((pair) => ({ pair, weight })),
      })
      return pairs.filter(
        ([a, b]) =>
          result.teams.findIndex((team) => team.playerIds.includes(a)) !==
          result.teams.findIndex((team) => team.playerIds.includes(b)),
      ).length
    }
    expect(apartWith(20)).toBe(0)
    expect(apartWith(20)).toBeLessThanOrEqual(apartWith(0))
  })

  it('takes the court size, else the group size', () => {
    expect(defaultTeamSize({ playersPerTeam: 5 }, { playersPerTeam: 7 })).toBe(7)
    expect(defaultTeamSize({ playersPerTeam: 5 }, undefined)).toBe(5)
  })
})

describe('affinity', () => {
  it('turns declarations and history into evidence', () => {
    const match = played('m', sheet(blue, lineup(['a', 'b'])), sheet(orange, lineup(['x', 'y'])))
    const bonds = computeBonds({
      ties: [{ groupId: GroupId.parse('g'), a: p('a'), b: p('x'), kind: 'apart' }],
      memberships: [{ playerId: p('new'), invitedBy: p('b') }],
      vouches: [],
      matches: [match, match, match],
      eventsByMatch: new Map(),
      attendances: [],
      finishedSessionIds: new Set(),
    })
    expect(knowEachOther(bondOf(bonds, p('b'), p('a')))).toBe(true)
    expect(closenessOf(bondOf(bonds, p('a'), p('x')))).toBe(0)
    expect(closenessOf(bondOf(bonds, p('new'), p('b')))).toBeGreaterThan(0.5)
    expect(withoutAcquaintance(bonds, ['a', 'b', 'stranger'].map(p))).toEqual(['stranger'])
    expect(withoutAcquaintance(bonds, ['new', 'b'].map(p))).toEqual([])
  })
})

describe('the next match', () => {
  function twoTeams(players: BalancerPlayer[]): TeamSheet[] {
    const result = balanceTeams({ players, teamCount: 2, teamSize: 7 })
    return [blue, orange].map((id, index) => {
      const ids = new Set(result.teams[index]?.playerIds)
      return sheet(
        id,
        arrangeLineup(
          players.filter((player) => ids.has(player.id)),
          7,
        ),
      )
    })
  }

  it('winner stays: whoever waited comes in, and losers fill up', () => {
    const players = people(14)
    const [home, away] = twoTeams(players)
    if (!home || !away) throw new Error('teams missing')
    const match = played('m1', home, away)
    const [first] = proposeNextMatches({
      players,
      teams: [home, away],
      played: [{ match, events: [goal(match, blue)] }],
      playersPerTeam: 7,
    })
    expect(first?.plan).toEqual({ kind: 'stays', teamId: blue })
    expect(first?.home.lineup).toEqual(home.lineup)
    expect(first?.entering.sort()).toEqual(['p12', 'p13'])
    expect(first?.leaving).toHaveLength(2)
    expect(first?.away).toMatchObject({ id: orange })
    expect(first?.keepAsTeams).toBe(true)
  })

  it('after a draw either side can stay', () => {
    const players = people(14)
    const [home, away] = twoTeams(players)
    if (!home || !away) throw new Error('teams missing')
    const plans = proposeNextMatches({
      players,
      teams: [home, away],
      played: [{ match: played('m1', home, away), events: [] }],
      playersPerTeam: 7,
    }).map((option) => option.plan)
    expect(plans.slice(0, 2)).toEqual([
      { kind: 'stays', teamId: blue },
      { kind: 'stays', teamId: orange },
    ])
  })

  it('with three fixed teams the one that rested plays, as it was', () => {
    const players = people(9, 3)
    const [a, b, c] = [
      sheet(blue, lineup(['gk0', 'p00', 'p01', 'p02'])),
      sheet(orange, lineup(['gk1', 'p03', 'p04', 'p05'])),
      sheet(green, lineup(['gk2', 'p06', 'p07', 'p08'])),
    ]
    const match = played('m1', a, b)
    const [first] = proposeNextMatches({
      players,
      teams: [a, b, c],
      played: [{ match, events: [goal(match, orange)] }],
      playersPerTeam: 4,
    })
    expect(first?.away).toEqual(b)
    expect(first?.home).toEqual(c)
    expect(first?.keepAsTeams).toBe(false)
  })

  it('with everyone playing, a rematch comes first', () => {
    const players = people(12)
    const [home, away] = twoTeams(players)
    if (!home || !away) throw new Error('teams missing')
    const options = proposeNextMatches({
      players,
      teams: [home, away],
      played: [{ match: played('m1', home, away), events: [] }],
      playersPerTeam: 7,
    })
    expect(options.map((option) => option.plan.kind)).toEqual(['rematch', 'remix'])
  })

  it('repeats an earlier match without who went home', () => {
    const match = played('m', sheet(blue, lineup(['a', 'b'])), sheet(orange, lineup(['c', 'd'])))
    const again = repeatMatch(match, [], new Set(['a', 'c', 'd'].map(p)))
    expect(again?.home.lineup.slots).toEqual(['a', null])
  })

  /* Hundreds of evenings: odd head counts, odd sizes, people leaving and arriving. */
  it(
    'always proposes a playable match, and rests nobody twice when places allow',
    { timeout: 60_000 },
    () => {
      for (let evening = 0; evening < 240; evening++) {
        const size = 4 + (evening % 5)
        const waitingCount = evening % size
        const all = people(size * 2 + waitingCount - 2)
        const first = balanceTeams({ players: all, teamCount: 2, teamSize: size })
        let teams = [blue, orange].map((id, index) => {
          const ids = new Set(first.teams[index]?.playerIds)
          return sheet(
            id,
            arrangeLineup(
              all.filter((player) => ids.has(player.id)),
              size,
            ),
          )
        })
        const history: { match: Match; events: MatchEvent[] }[] = []
        for (let number = 0; number < 7; number++) {
          const [home, away] = teams
          if (!home || !away) throw new Error('teams missing')
          const match = played(`e${evening}-${number}`, home, away)
          const result = (evening + number) % 3
          const events = result === 2 ? [] : [goal(match, result === 0 ? home.id : away.id)]
          history.push({ match, events })
          /* Every other evening, one person is away for match four and back after. */
          const present = evening % 2 === 1 && number === 3 ? all.slice(0, -1) : all
          const options = proposeNextMatches({
            players: present,
            teams,
            played: history,
            playersPerTeam: size,
          })
          expect(options.length).toBeGreaterThan(0)
          const onPitchLast = new Set([...squadOf(home.lineup), ...squadOf(away.lineup)])
          for (const option of options) {
            const ids = [...squadOf(option.home.lineup), ...squadOf(option.away.lineup)]
            expect(new Set(ids).size, `evening ${evening}, match ${number}`).toBe(ids.length)
            for (const id of ids) expect(present.some((player) => player.id === id)).toBe(true)
            expect(Lineup.safeParse(option.home.lineup).success).toBe(true)
            expect(Lineup.safeParse(option.away.lineup).success).toBe(true)
            /* Places left for outfield players once a goalkeeper has the goal. */
            const places =
              option.plan.kind === 'stays'
                ? Math.min(option.home.lineup.slots.length, option.away.lineup.slots.length) - 1
                : option.plan.kind === 'remix'
                  ? size * 2 - 2
                  : 0
            const waited = present.filter(
              (player) => player.position !== 'goalkeeper' && !onPitchLast.has(player.id),
            )
            if (waited.length > places) continue
            for (const player of waited) {
              expect(ids, `evening ${evening}, match ${number}, ${option.plan.kind}`).toContain(
                player.id,
              )
            }
          }
          const chosen = options[number % options.length]
          if (!chosen) throw new Error('no option')
          teams = [chosen.home, chosen.away]
        }
      }
    },
  )
})
