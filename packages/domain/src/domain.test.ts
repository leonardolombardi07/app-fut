import { describe, expect, it } from 'vitest'
import {
  AttendanceId,
  Instant,
  LedgerEntryId,
  LocalDate,
  MatchEventId,
  MatchId,
  PlayerId,
  SessionId,
  GroupId,
  TeamId,
  balanceTeams,
  can,
  computeRecords,
  balances,
  centavos,
  parseCentavos,
  chargedPeriods,
  defaultLedgerSettings,
  effectOn,
  effectiveEntries,
  ledgerAccess,
  mayAmend,
  mayRecordExpense,
  mayRecordPayment,
  positions,
  mayEditPool,
  pairwiseDebts,
  poolProblem,
  seesPool,
  postings,
  potCash,
  resolveSplit,
  settlePlan,
  claimPermissions,
  claimsOf,
  creditedGoals,
  computeRating,
  tableOf,
  dataQualityOf,
  evaluateEntry,
  generateRoundRobin,
  inviteState,
  lastUndoable,
  skillScore,
  placeOf,
  reliabilityOf,
  rosterOf,
  ruleForStanding,
  scoreOf,
  summarize,
  pollWinner,
  tallyPoll,
  topScorers,
  type Attendance,
  type BalancerPlayer,
  type EntryRule,
  type LedgerEntry,
  type Lineup,
  type Match,
  type MatchEvent,
  type TrustProfile,
} from './index'

function at(minute: number): Instant {
  return Instant.parse(`2026-11-19T21:${String(minute).padStart(2, '0')}:00Z`)
}
function player(name: string): PlayerId {
  return PlayerId.parse(name)
}
function team(name: string): TeamId {
  return TeamId.parse(name)
}
const admin = player('admin')
function side(name: string, ...names: string[]) {
  const lineup: Lineup = {
    formation: [1],
    slots: [null, null],
    bench: names.map(player),
  }
  return { name, kit: 'blue' as const, lineup }
}

describe('rosterOf', () => {
  const sessionId = SessionId.parse('s1')
  function answer(name: string, minute: number, value: 'in' | 'out' = 'in'): Attendance {
    return {
      id: AttendanceId.parse(`a-${name}`),
      sessionId,
      playerId: player(name),
      answer: value,
      answeredAt: at(minute),
      present: null,
    }
  }

  it('confirms in order of answer and waitlists the overflow', () => {
    const roster = rosterOf(2, [
      answer('c', 3),
      answer('a', 1),
      answer('b', 2),
      answer('d', 4, 'out'),
    ])
    expect(roster.confirmed.map((a) => a.playerId)).toEqual(['a', 'b'])
    expect(roster.waitlist.map((a) => a.playerId)).toEqual(['c'])
    expect(placeOf(roster, player('c'))).toEqual({ status: 'waitlisted', position: 1 })
    expect(placeOf(roster, player('d'))).toEqual({ status: 'out' })
    expect(placeOf(roster, player('z'))).toEqual({ status: 'unanswered' })
  })

  it('promotes the next in line when someone drops out, with no other change', () => {
    const roster = rosterOf(2, [answer('a', 1, 'out'), answer('b', 2), answer('c', 3)])
    expect(roster.confirmed.map((a) => a.playerId)).toEqual(['b', 'c'])
    expect(roster.waitlist).toEqual([])
  })
})

describe('match projections', () => {
  const match: Pick<Match, 'homeTeamId' | 'awayTeamId'> = {
    homeTeamId: team('blue'),
    awayTeamId: team('orange'),
  }
  const matchId = MatchId.parse('m1')
  function goal(id: string, teamName: string, minute: number, scorer?: string): MatchEvent {
    return {
      id: MatchEventId.parse(id),
      matchId,
      at: at(minute),
      seq: 0,
      recordedBy: admin,
      source: 'admin',
      status: 'official',
      type: 'goal',
      teamId: team(teamName),
      ...(scorer === undefined ? {} : { scorerId: player(scorer) }),
    }
  }
  function voidOf(id: string, targetId: string, minute: number): MatchEvent {
    return {
      id: MatchEventId.parse(id),
      matchId,
      at: at(minute),
      seq: 0,
      recordedBy: admin,
      source: 'admin',
      status: 'official',
      type: 'void',
      targetId: MatchEventId.parse(targetId),
    }
  }

  it('counts official goals and ignores voided and pending ones', () => {
    const pending: MatchEvent = { ...goal('g4', 'orange', 9), status: 'pending' }
    const events = [goal('g1', 'blue', 1), goal('g2', 'orange', 2), goal('g3', 'blue', 3), pending]
    expect(scoreOf(match, events)).toEqual({ home: 2, away: 1 })
    expect(scoreOf(match, [...events, voidOf('v1', 'g3', 4)])).toEqual({ home: 1, away: 1 })
  })

  it('orders events with the same timestamp by sequence', () => {
    const first: MatchEvent = { ...goal('zz', 'blue', 5), seq: 1 }
    const second: MatchEvent = { ...goal('aa', 'orange', 5), seq: 2 }
    expect(lastUndoable([second, first])?.id).toBe('aa')
  })

  it('undo targets the latest effective event', () => {
    const events = [goal('g1', 'blue', 1), goal('g2', 'orange', 2), voidOf('v1', 'g2', 3)]
    expect(lastUndoable(events)?.id).toBe('g1')
    expect(lastUndoable([])).toBeUndefined()
  })

  it('reports data quality and scorers', () => {
    expect(dataQualityOf([])).toBe('none')
    expect(dataQualityOf([goal('g1', 'blue', 1)])).toBe('resultOnly')
    expect(dataQualityOf([goal('g1', 'blue', 1, 'leo'), goal('g2', 'blue', 2)])).toBe('partial')
    const full = [
      goal('g1', 'blue', 1, 'leo'),
      goal('g2', 'blue', 2, 'leo'),
      goal('g3', 'orange', 3, 'pedro'),
    ]
    expect(dataQualityOf(full)).toBe('full')
    expect(topScorers(full).map((row) => [row.playerId, row.goals])).toEqual([
      ['leo', 2],
      ['pedro', 1],
    ])
  })
})

describe('ledger', () => {
  const base = { groupId: GroupId.parse('g'), recordedBy: admin, attachments: [] }
  const day = LocalDate.parse('2026-11-20')
  const entries: LedgerEntry[] = [
    {
      ...base,
      id: LedgerEntryId.parse('c1'),
      playerId: player('leo'),
      at: at(1),
      kind: 'charge',
      amount: centavos(3000),
      reason: 'dropIn',
    },
    {
      ...base,
      id: LedgerEntryId.parse('c2'),
      playerId: player('pedro'),
      at: at(2),
      kind: 'charge',
      amount: centavos(3000),
      reason: 'dropIn',
    },
    {
      ...base,
      id: LedgerEntryId.parse('p1'),
      from: player('leo'),
      to: 'pot',
      at: at(3),
      kind: 'payment',
      amount: centavos(3000),
      method: 'pix',
    },
    {
      ...base,
      id: LedgerEntryId.parse('c3'),
      playerId: player('pedro'),
      at: at(4),
      kind: 'charge',
      amount: centavos(9999),
      reason: 'other',
    },
    {
      ...base,
      id: LedgerEntryId.parse('r1'),
      at: at(5),
      kind: 'reversal',
      reversesId: LedgerEntryId.parse('c3'),
    },
  ]

  /* Pedro bought a ball for himself, Leo and Ana; the pot paid the court and kept it. */
  const ball: LedgerEntry = {
    ...base,
    id: LedgerEntryId.parse('e1'),
    at: at(6),
    kind: 'expense',
    category: 'equipment',
    amount: centavos(10000),
    paidBy: player('pedro'),
    date: day,
    method: 'equal',
    shares: [
      { party: player('pedro'), amount: centavos(3334) },
      { party: player('leo'), amount: centavos(3333) },
      { party: player('ana'), amount: centavos(3333) },
    ],
  }
  const court: LedgerEntry = {
    ...base,
    id: LedgerEntryId.parse('e2'),
    at: at(7),
    kind: 'expense',
    category: 'court',
    amount: centavos(80000),
    paidBy: 'pot',
    date: day,
    method: 'equal',
    shares: [{ party: 'pot', amount: centavos(80000) }],
  }

  it('computes balances, ignoring reversed entries', () => {
    const result = balances(entries)
    expect(result.get(player('leo'))).toBeUndefined()
    expect(result.get(player('pedro'))).toBe(3000)
  })

  it('summarizes what is outstanding, received, spent and in the pot', () => {
    expect(summarize([...entries, court])).toEqual({
      outstanding: 3000,
      received: 3000,
      spent: 80000,
      cash: -77000,
      debtors: 1,
    })
  })

  it('keeps every entry zero-sum, so positions always add up to nothing', () => {
    const all = [...entries, ball, court]
    for (const entry of effectiveEntries(all)) {
      expect(postings(entry).reduce((sum, posting) => sum + posting.amount, 0)).toBe(0)
    }
    expect([...positions(all).values()].reduce((sum, amount) => sum + amount, 0)).toBe(0)
  })

  it('makes the payer of a shared expense owed by the others', () => {
    const result = positions([ball])
    expect(result.get(player('pedro'))).toBe(-6666)
    expect(result.get(player('leo'))).toBe(3333)
    expect(result.get(player('ana'))).toBe(3333)
    expect(effectOn(ball, player('ana'))).toBe(3333)
  })

  it('lets the pot absorb what it paid, moving only its cash', () => {
    expect(positions([court]).size).toBe(0)
    expect(potCash([court])).toBe(-80000)
  })

  it('takes an edited expense in place of the one it replaces', () => {
    const edited: LedgerEntry = {
      ...ball,
      id: LedgerEntryId.parse('e1b'),
      at: at(8),
      amount: centavos(9000),
      shares: [
        { party: player('leo'), amount: centavos(4500) },
        { party: player('ana'), amount: centavos(4500) },
      ],
      replacesId: LedgerEntryId.parse('e1'),
    }
    const result = positions([ball, edited])
    expect(result.get(player('pedro'))).toBe(-9000)
    expect(result.get(player('leo'))).toBe(4500)
    expect(effectiveEntries([ball, edited]).map((entry) => entry.id)).toEqual(['e1b'])
  })

  it('resolves splits to the centavo, with leftovers to the first listed', () => {
    const among = [player('a'), player('b'), player('c')]
    expect(resolveSplit(centavos(100), { method: 'equal', among })).toEqual({
      shares: [
        { party: player('a'), amount: 34 },
        { party: player('b'), amount: 33 },
        { party: player('c'), amount: 33 },
      ],
    })
    const weighted = resolveSplit(centavos(1000), {
      method: 'units',
      shares: [
        { party: player('a'), units: 1 },
        { party: player('b'), units: 2 },
        { party: player('c'), units: 3 },
      ],
    })
    expect('shares' in weighted && weighted.shares.map((share) => share.amount)).toEqual([
      167, 333, 500,
    ])
    expect(
      resolveSplit(centavos(100), {
        method: 'amounts',
        shares: [
          { party: player('a'), amount: centavos(60) },
          { party: 'pot', amount: centavos(30) },
        ],
      }),
    ).toEqual({ problem: 'mismatch' })
    expect(
      resolveSplit(centavos(100), { method: 'equal', among: [player('a'), player('a')] }),
    ).toEqual({
      problem: 'duplicate',
    })
  })

  it('always adds weighted shares back up to the total', () => {
    for (let total = 1; total < 400; total += 7) {
      const result = resolveSplit(centavos(total), {
        method: 'units',
        shares: [
          { party: player('a'), units: 3 },
          { party: player('b'), units: 7 },
          { party: 'pot', units: 1 },
        ],
      })
      expect(
        'shares' in result && result.shares.reduce((sum, share) => sum + share.amount, 0),
      ).toBe(total)
    }
  })

  it('plans few payments that leave everyone even', () => {
    const current = positions([...entries, ball, court])
    const plan = settlePlan(current)
    const after = new Map<string, number>(current)
    for (const transfer of plan) {
      after.set(transfer.from, (after.get(transfer.from) ?? 0) - transfer.amount)
      after.set(transfer.to, (after.get(transfer.to) ?? 0) + transfer.amount)
    }
    expect([...after.values()].every((amount) => amount === 0)).toBe(true)
    expect(plan.length).toBeLessThan(current.size)
  })

  it('keeps debts pair by pair, netting a payment only against its own pair', () => {
    const all = [...entries, ball]
    const debts = pairwiseDebts(all)
    expect(debts).toContainEqual({ from: player('pedro'), to: 'pot', amount: 3000 })
    expect(debts).toContainEqual({ from: player('leo'), to: player('pedro'), amount: 3333 })
    expect(debts).toContainEqual({ from: player('ana'), to: player('pedro'), amount: 3333 })
    const after = new Map<string, number>()
    for (const debt of debts) {
      after.set(debt.from, (after.get(debt.from) ?? 0) + debt.amount)
      after.set(debt.to, (after.get(debt.to) ?? 0) - debt.amount)
    }
    for (const [party, amount] of positions(all)) expect(after.get(party)).toBe(amount)
  })

  it('knows which months were charged, until a fee is reversed', () => {
    const fee: LedgerEntry = {
      ...base,
      id: LedgerEntryId.parse('m1'),
      playerId: player('leo'),
      at: at(1),
      kind: 'charge',
      amount: centavos(12000),
      reason: 'monthly',
      period: '2026-11',
    }
    expect(chargedPeriods([fee]).has('2026-11')).toBe(true)
    const undone: LedgerEntry = {
      ...base,
      id: LedgerEntryId.parse('m1r'),
      at: at(2),
      kind: 'reversal',
      reversesId: LedgerEntryId.parse('m1'),
    }
    expect(chargedPeriods([fee, undone]).size).toBe(0)
  })

  it('lets members record only what came out of their own pocket, when the group allows it', () => {
    const closed = ledgerAccess('member', defaultLedgerSettings)
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    const own = { paidBy: player('leo'), shares: [{ party: player('ana') }] }
    expect(mayRecordExpense(closed, player('leo'), own)).toBe(false)
    expect(mayRecordExpense(open, player('leo'), own)).toBe(true)
    expect(mayRecordExpense(open, player('ana'), own)).toBe(false)
    expect(mayRecordExpense(open, player('leo'), { ...own, shares: [{ party: 'pot' }] })).toBe(
      false,
    )
    expect(mayRecordPayment(open, player('leo'), { from: player('leo'), to: 'pot' })).toBe(false)
    expect(mayRecordPayment(open, player('leo'), { from: player('leo'), to: player('ana') })).toBe(
      true,
    )
    expect(ledgerAccess('admin', defaultLedgerSettings).sees).toBe('everything')
    expect(ledgerAccess('outsider', defaultLedgerSettings).sees).toBe('none')
    expect(mayAmend(open, player('leo'), { ...ball, recordedBy: player('leo') })).toBe(true)
    expect(mayAmend(open, player('leo'), ball)).toBe(false)
  })
})

describe('competition', () => {
  const ids = ['a', 'b', 'c', 'd'].map(team)

  it('round-robin pairs every team exactly once', () => {
    for (const count of [2, 3, 4, 5, 6, 7, 8]) {
      const teams = Array.from({ length: count }, (_, i) => team(`t${i}`))
      const rounds = generateRoundRobin(teams)
      const pairs = rounds.flat().map((p) => [p.home, p.away].sort().join('-'))
      expect(new Set(pairs).size).toBe((count * (count - 1)) / 2)
      expect(pairs.length).toBe((count * (count - 1)) / 2)
      for (const round of rounds) {
        const playing = round.flatMap((p) => [p.home, p.away])
        expect(new Set(playing).size).toBe(playing.length)
      }
    }
    expect(generateRoundRobin([team('solo')])).toEqual([])
  })

  it('orders the table by points, then its tiebreakers', () => {
    function finished(id: string, home: string, away: string): Match {
      return {
        id: MatchId.parse(id),
        context: {
          kind: 'session',
          sessionId: SessionId.parse('s'),
          sides: { home: side(home), away: side(away) },
        },
        homeTeamId: team(home),
        awayTeamId: team(away),
        status: 'finished',
      }
    }
    function goals(matchId: string, teamName: string, count: number): MatchEvent[] {
      return Array.from({ length: count }, (_, i) => ({
        id: MatchEventId.parse(`${matchId}-${teamName}-${i}`),
        matchId: MatchId.parse(matchId),
        at: at(i),
        seq: i,
        recordedBy: admin,
        source: 'admin' as const,
        status: 'official' as const,
        type: 'goal' as const,
        teamId: team(teamName),
      }))
    }
    const matches = [finished('m1', 'a', 'b'), finished('m2', 'c', 'd'), finished('m3', 'a', 'c')]
    const events = new Map([
      [MatchId.parse('m1'), [...goals('m1', 'a', 3), ...goals('m1', 'b', 1)]],
      [MatchId.parse('m2'), [...goals('m2', 'c', 2), ...goals('m2', 'd', 2)]],
      [MatchId.parse('m3'), [...goals('m3', 'a', 0), ...goals('m3', 'c', 1)]],
    ])
    const table = tableOf(
      ids,
      matches.map((match) => ({ match, result: scoreOf(match, events.get(match.id) ?? []) })),
      {
        points: { win: 3, draw: 1, loss: 0 },
        tiebreakers: ['goalDifference', 'goalsFor'],
      },
    )
    expect(table.map((row) => [row.teamId, row.points, row.goalDifference])).toEqual([
      ['c', 4, 1],
      ['a', 3, 1],
      ['d', 1, 0],
      ['b', 0, -2],
    ])
  })
})

describe('entry policy', () => {
  const profile: TrustProfile = {
    phone: true,
    identity: false,
    vouched: true,
    games: 4,
    reliability: 90,
    hasDebt: false,
  }
  const policy: EntryRule = {
    kind: 'all',
    rules: [
      {
        kind: 'any',
        rules: [
          { kind: 'signal', signal: 'identity' },
          { kind: 'signal', signal: 'vouched' },
        ],
      },
      { kind: 'minGames', games: 10 },
      { kind: 'minReliability', percent: 85 },
    ],
  }

  it('reports exactly the rules that are not met', () => {
    expect(evaluateEntry(policy, profile)).toEqual({
      allowed: false,
      unmet: [{ kind: 'minGames', games: 10 }],
    })
    expect(evaluateEntry(policy, { ...profile, games: 12 })).toEqual({ allowed: true })
    expect(evaluateEntry({ kind: 'open' }, { ...profile, phone: false })).toEqual({ allowed: true })
  })

  it('binds members only to the debt rule, and admins to nothing', () => {
    expect(ruleForStanding(policy, 'guest')).toBe(policy)
    expect(ruleForStanding(policy, 'outsider')).toBe(policy)
    expect(ruleForStanding(policy, 'member')).toEqual({ kind: 'open' })
    const withDebt: EntryRule = { kind: 'all', rules: [policy, { kind: 'noDebt' }] }
    expect(ruleForStanding(withDebt, 'member')).toEqual({ kind: 'noDebt' })
    expect(ruleForStanding(withDebt, 'admin')).toEqual({ kind: 'open' })
  })

  it('does not punish players with no reliability history', () => {
    const rule: EntryRule = { kind: 'minReliability', percent: 85 }
    expect(evaluateEntry(rule, { ...profile, reliability: null })).toEqual({ allowed: true })
    expect(evaluateEntry(rule, { ...profile, reliability: 50 }).allowed).toBe(false)
    expect(reliabilityOf([])).toBeNull()
    expect(reliabilityOf([{ showedUp: true }, { showedUp: true }, { showedUp: false }])).toBe(67)
  })
})

describe('balanceTeams', () => {
  function squad(): BalancerPlayer[] {
    const ratings = [5, 4.5, 4.5, 4, 4, 3.5, 3.5, 3, 3, 2.5, 2, 2]
    return [
      { id: player('gk1'), rating: 4, position: 'goalkeeper' },
      { id: player('gk2'), rating: 2.5, position: 'goalkeeper' },
      ...ratings.map((rating, i): BalancerPlayer => ({
        id: player(`p${String(i).padStart(2, '0')}`),
        rating,
        position: 'midfielder',
      })),
    ]
  }

  it('gives each team one goalkeeper, equal sizes and a small spread', () => {
    const result = balanceTeams({ players: squad(), teamCount: 2 })
    expect(result.teams.map((t) => t.goalkeepers)).toEqual([1, 1])
    expect(result.teams.map((t) => t.playerIds.length)).toEqual([7, 7])
    expect(result.spread).toBeLessThanOrEqual(0.5)
    expect(result.violations).toBe(0)
  })

  it('honours keep-together and keep-apart pairs', () => {
    const result = balanceTeams({
      players: squad(),
      teamCount: 2,
      keepTogether: [[player('p00'), player('p11')]],
      keepApart: [[player('p01'), player('p02')]],
    })
    function teamOf(id: string): number {
      return result.teams.findIndex((t) => t.playerIds.includes(player(id)))
    }
    expect(teamOf('p00')).toBe(teamOf('p11'))
    expect(teamOf('p01')).not.toBe(teamOf('p02'))
    expect(result.violations).toBe(0)
  })

  it('is deterministic and supports more than two teams', () => {
    const a = balanceTeams({ players: squad(), teamCount: 3 })
    const b = balanceTeams({ players: squad().reverse(), teamCount: 3 })
    expect(a.teams.map((t) => [...t.playerIds].sort())).toEqual(
      b.teams.map((t) => [...t.playerIds].sort()),
    )
    expect(a.teams.reduce((sum, t) => sum + t.playerIds.length, 0)).toBe(14)
    expect(() => balanceTeams({ players: squad(), teamCount: 1 })).toThrow(RangeError)
  })
})

describe('rating', () => {
  it('starts as the attributes and shifts with peers and results', () => {
    const overall = skillScore(70)
    const none = { won: 0, drawn: 0, lost: 0 }
    const fresh = computeRating({ overall, peerRatings: [], results: none })
    expect(fresh).toMatchObject({ value: 70, confidence: 0, provisional: false })

    const veteran = computeRating({
      overall,
      peerRatings: [4, 4, 5, 4, 1],
      results: { won: 30, drawn: 5, lost: 5 },
    })
    expect(veteran.value).toBeGreaterThan(75)
    expect(veteran.parts.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1, 10)
    const results = veteran.parts.find((part) => part.source === 'results')
    const adminPart = veteran.parts.find((part) => part.source === 'admin')
    expect(results?.weight).toBeGreaterThan(adminPart?.weight ?? 1)
  })

  it('leaves a star where they are for winning half the games', () => {
    const even = computeRating({
      overall: skillScore(92),
      peerRatings: [],
      results: { won: 20, drawn: 0, lost: 20 },
    })
    expect(even.value).toBe(92)
  })

  it('says when it knows nothing, and never shows that as zero', () => {
    const unknown = computeRating({
      overall: null,
      peerRatings: [],
      results: { won: 0, drawn: 0, lost: 0 },
    })
    expect(unknown).toMatchObject({ value: 70, provisional: true })
    expect(unknown.parts.find((part) => part.source === 'admin')?.value).toBeNull()
  })
})

describe('invites and polls', () => {
  it('reports invite state', () => {
    const invite = { maxUses: 2, uses: 1, expiresAt: at(30) }
    expect(inviteState(invite, at(10))).toBe('open')
    expect(inviteState({ ...invite, uses: 2 }, at(10))).toBe('exhausted')
    expect(inviteState(invite, at(30))).toBe('expired')
    expect(inviteState({ ...invite, maxUses: null, uses: 99 }, at(10))).toBe('open')
  })

  it('counts one vote per voter, the latest', () => {
    const votes = [
      { voterId: player('a'), choiceId: player('x') },
      { voterId: player('b'), choiceId: player('y') },
      { voterId: player('a'), choiceId: player('y') },
    ]
    expect(tallyPoll({ votes })).toEqual([{ choiceId: 'y', votes: 2 }])
  })

  it('crowns the clear leader of a closed poll, and nobody on a tie', () => {
    const votes = [
      { voterId: player('a'), choiceId: player('x') },
      { voterId: player('b'), choiceId: player('x') },
      { voterId: player('c'), choiceId: player('y') },
    ]
    expect(pollWinner({ status: 'closed', votes })).toBe('x')
    expect(pollWinner({ status: 'open', votes })).toBeNull()
    expect(pollWinner({ status: 'closed', votes: votes.slice(1) })).toBeNull()
    expect(pollWinner({ status: 'closed', votes: [] })).toBeNull()
  })
})

describe('records and permissions', () => {
  it('computes results, goals and sessions per player', () => {
    const sessionId = SessionId.parse('s1')
    const matchId = MatchId.parse('m1')
    const match: Match = {
      id: matchId,
      context: {
        kind: 'session',
        sessionId,
        sides: { home: side('Azul', 'leo', 'pedro'), away: side('Laranja', 'caio') },
      },
      homeTeamId: team('blue'),
      awayTeamId: team('orange'),
      status: 'finished',
    }
    const goal: MatchEvent = {
      id: MatchEventId.parse('g1'),
      matchId,
      at: at(1),
      seq: 0,
      recordedBy: admin,
      source: 'admin',
      status: 'official',
      type: 'goal',
      teamId: team('blue'),
      scorerId: player('leo'),
    }
    const records = computeRecords(
      [match, { ...match, id: MatchId.parse('m2'), status: 'scheduled' }],
      new Map([[matchId, [goal]]]),
    )
    expect(records.get(player('leo'))).toMatchObject({ games: 1, won: 1, goals: 1, sessions: 1 })
    expect(records.get(player('pedro'))).toMatchObject({ games: 1, won: 1, goals: 0 })
    expect(records.get(player('caio'))).toMatchObject({ games: 1, lost: 1 })
  })

  it('lets admins manage and members only answer', () => {
    expect(can('admin', 'ledger.edit')).toBe(true)
    expect(can('member', 'session.answer')).toBe(true)
    expect(can('member', 'ledger.edit')).toBe(false)
    expect(can('outsider', 'session.answer')).toBe(false)
  })
})

describe('goal claims', () => {
  const matchId = MatchId.parse('m1')
  const base = {
    matchId,
    at: at(1),
    recordedBy: admin,
    source: 'admin' as const,
    status: 'official' as const,
  }
  const goalId = MatchEventId.parse('g1')
  const claimId = MatchEventId.parse('c1')
  const goal: MatchEvent = { ...base, id: goalId, seq: 0, type: 'goal', teamId: team('blue') }
  const claim: MatchEvent = {
    ...base,
    id: claimId,
    seq: 1,
    type: 'claim',
    targetId: goalId,
    playerId: player('leo'),
  }
  function settle(id: string, seq: number, type: 'confirm' | 'reject'): MatchEvent {
    return { ...base, id: MatchEventId.parse(id), seq, type, targetId: claimId }
  }

  it('credits the scorer only once the claim is confirmed', () => {
    expect(claimsOf([goal, claim]).map((row) => row.state)).toEqual(['pending'])
    expect(creditedGoals([goal, claim])[0]?.scorerId).toBeUndefined()
    expect(topScorers([goal, claim])).toEqual([])

    const confirmed = [goal, claim, settle('k1', 2, 'confirm')]
    expect(claimsOf(confirmed).map((row) => row.state)).toEqual(['confirmed'])
    expect(creditedGoals(confirmed)[0]?.scorerId).toBe('leo')
    expect(topScorers(confirmed)).toEqual([{ playerId: 'leo', goals: 1, assists: 0 }])
    /* The goal itself was never edited, and the score is unchanged. */
    expect(scoreOf({ homeTeamId: team('blue'), awayTeamId: team('orange') }, confirmed)).toEqual({
      home: 1,
      away: 0,
    })
  })

  it('lets a rejection win, and drops claims on a goal that was undone', () => {
    const rejected = [goal, claim, settle('k1', 2, 'confirm'), settle('r1', 3, 'reject')]
    expect(claimsOf(rejected).map((row) => row.state)).toEqual(['rejected'])
    expect(creditedGoals(rejected)[0]?.scorerId).toBeUndefined()

    const undo: MatchEvent = {
      ...base,
      id: MatchEventId.parse('v1'),
      seq: 2,
      type: 'void',
      targetId: goalId,
    }
    expect(claimsOf([goal, claim, undo])).toEqual([])
    /* Undo targets play, never a claim. */
    expect(lastUndoable([goal, claim])?.id).toBe('g1')
  })

  it('decides who may settle a claim', () => {
    const onPitch = [player('leo'), player('pedro'), player('caio')]
    const input = { claim: { playerId: player('leo') }, onPitch }
    expect(claimPermissions({ ...input, playerId: player('leo'), operatesBoard: false })).toEqual({
      confirm: false,
      reject: false,
    })
    expect(claimPermissions({ ...input, playerId: player('pedro'), operatesBoard: false })).toEqual(
      {
        confirm: true,
        reject: false,
      },
    )
    expect(claimPermissions({ ...input, playerId: player('rafa'), operatesBoard: false })).toEqual({
      confirm: false,
      reject: false,
    })
    expect(claimPermissions({ ...input, playerId: player('rafa'), operatesBoard: true })).toEqual({
      confirm: true,
      reject: true,
    })
    /* Even an organizer does not confirm their own goal. */
    expect(claimPermissions({ ...input, playerId: player('leo'), operatesBoard: true })).toEqual({
      confirm: false,
      reject: true,
    })
  })
})

describe('parseCentavos', () => {
  it('reads reais as people type them, without floating point', () => {
    expect(parseCentavos('30')).toBe(3000)
    expect(parseCentavos('R$ 1.234,56')).toBe(123456)
    expect(parseCentavos('12,5')).toBe(1250)
    expect(parseCentavos('12.5')).toBe(1250)
    expect(parseCentavos('1.200')).toBe(120000)
    expect(parseCentavos('0,1')).toBe(10)
    expect(parseCentavos('19,99')).toBe(1999)
  })

  it('refuses what is not an amount', () => {
    for (const text of ['', 'abc', '1,234', '-5', '1,2,3', '12.345,6x']) {
      expect(parseCentavos(text)).toBeUndefined()
    }
  })
})

describe('rateios', () => {
  const pool = { members: [player('leo'), player('ana')], createdBy: player('leo') }

  it('keeps everyone but its members and the pot out', () => {
    expect(poolProblem(pool, [player('leo'), 'pot'])).toBeUndefined()
    expect(poolProblem(pool, [player('leo'), player('bia')])).toBe('outsider')
  })

  it('is edited by organizers, or by whoever made it when members may record', () => {
    const open = ledgerAccess('member', { recording: 'members', visibility: 'own' })
    expect(mayEditPool(open, player('leo'), pool)).toBe(true)
    expect(mayEditPool(open, player('ana'), pool)).toBe(false)
    expect(seesPool(open, player('ana'), pool)).toBe(true)
    expect(seesPool(open, player('bia'), pool)).toBe(false)
  })
})
