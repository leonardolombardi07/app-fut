import {
  balances,
  effectiveEvents,
  resourceNames,
  resources,
  rosterOf,
  scoreOf,
  type CommandInput,
  type CommandName,
} from '@repo/domain'
import {
  createDb,
  createHttpHandlers,
  createMockBackend,
  createSeed,
  fixedNow,
  seedIds,
} from '@repo/mocks'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ApiRequestError, createApiClient, type ApiClient } from './client'

/*
 * Contract tests: black-box, over HTTP, through the typed client. They run
 * against the mock server today and are the handoff artifact for the backend
 * build: the real API must pass them unchanged.
 *
 * EXCEPT the tests whose name starts with "MOCK ONLY". Those pin down shortcuts
 * the mock takes because it has no sessions and no payment provider. The real
 * API must NOT behave that way; each one says what replaces it.
 */

const baseUrl = 'http://api.test'
const server = setupServer()
let nextId = 0
function id(): string {
  nextId += 1
  return `test-${nextId}`
}

const leo = 'player-leo' /* admin */
const pedro = 'player-pedro' /* member, verified */
const vini = 'player-vini' /* guest, vouched, owes a drop-in */
const yuri = 'player-yuri' /* outsider */

let actor: string | undefined
let api: ApiClient

function as(playerId: string | undefined): ApiClient {
  actor = playerId
  return api
}

async function refusal(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof ApiRequestError) return error.code
    throw error
  }
  return 'accepted'
}

beforeAll(() => {
  server.listen()
})
afterAll(() => {
  server.close()
})
beforeEach(() => {
  /* A fresh, identical world for every test. */
  const backend = createMockBackend({
    db: createDb({ seed: () => createSeed(new Date(fixedNow)) }),
    now: () => new Date(fixedNow),
    newId: id,
  })
  server.use(...createHttpHandlers(backend))
  api = createApiClient({ baseUrl, actor: () => actor, newCommandId: id })
  actor = leo
})
afterEach(() => {
  server.resetHandlers()
})

describe('reads', () => {
  it('lists every resource in the shape the contract promises', async () => {
    for (const resource of resourceNames) {
      const rows = await api.list(resource)
      expect(resources[resource].array().safeParse(rows).success, resource).toBe(true)
    }
    expect((await api.list('players')).length).toBeGreaterThan(10)
  })

  it('answers 404 for a resource that does not exist', async () => {
    const response = await fetch(`${baseUrl}/api/v1/nope`)
    expect(response.status).toBe(404)
  })
})

describe('command envelope', () => {
  it('refuses unknown commands, malformed input and missing actors', async () => {
    const unknown = await fetch(`${baseUrl}/api/v1/commands/nope`, { method: 'POST', body: '{}' })
    expect(unknown.status).toBe(404)

    const bad = { groupId: seedIds.group, policy: { kind: 'nonsense' } }
    expect(
      await refusal(
        api.command('setEntryPolicy', bad as unknown as CommandInput<'setEntryPolicy'>),
      ),
    ).toBe('invalid')

    expect(
      await refusal(
        as(undefined).command('setEntryPolicy', {
          groupId: seedIds.group,
          policy: { kind: 'open' },
        }),
      ),
    ).toBe('unauthenticated')
    expect(
      await refusal(
        as('player-ghost').command('setEntryPolicy', {
          groupId: seedIds.group,
          policy: { kind: 'open' },
        }),
      ),
    ).toBe('unauthenticated')
  })

  it('applies a command once, however many times it is retried', async () => {
    const payment: CommandInput<'registerPayment'> = {
      entryId: 'entry-retry',
      groupId: seedIds.group,
      playerId: 'player-nando',
      amount: 12000,
      method: 'cash',
    }
    const before = (await api.list('ledger')).length
    await api.command('registerPayment', payment, { commandId: 'same-command' })
    await api.command(
      'registerPayment',
      { ...payment, entryId: 'entry-retry-2' },
      { commandId: 'same-command' },
    )
    expect((await api.list('ledger')).length).toBe(before + 1)
  })
})

describe('authorization', () => {
  const adminOnly: { [Name in CommandName]?: CommandInput<Name> } = {
    setEntryPolicy: { groupId: seedIds.group, policy: { kind: 'open' } },
    addPlayers: {
      groupId: seedIds.group,
      players: [{ playerId: 'player-new', membershipId: 'membership-new', name: 'Novo' }],
    },
    createSession: {
      sessionId: 'session-new',
      groupId: seedIds.group,
      venueId: 'venue-aterro',
      startsAt: '2026-12-03T00:00:00.000Z',
      capacity: 14,
      courtCost: 0,
    },
    addCharge: {
      entryId: 'entry-new',
      groupId: seedIds.group,
      playerId: pedro,
      amount: 1000,
      reason: 'other',
    },
    startSession: { sessionId: seedIds.nextSession },
    openCall: {
      callId: 'call-new',
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      role: 'outfield',
      spots: 1,
      policy: { kind: 'open' },
    },
  }

  for (const [name, input] of Object.entries(adminOnly) as [
    CommandName,
    CommandInput<CommandName>,
  ][]) {
    it(`${name}: a member is refused, an admin is not`, async () => {
      expect(await refusal(as(pedro).command(name, input))).toBe('forbidden')
      expect(await refusal(as(yuri).command(name, input))).toBe('forbidden')
      expect(await refusal(as(leo).command(name, input))).toBe('accepted')
    })
  }

  it('lets a player answer only for themselves', async () => {
    const answer = {
      attendanceId: 'attendance-x',
      sessionId: seedIds.nextSession,
      answer: 'in' as const,
    }
    expect(
      await refusal(as(pedro).command('answerSession', { ...answer, playerId: 'player-rafa' })),
    ).toBe('forbidden')
    expect(await refusal(as(pedro).command('answerSession', { ...answer, playerId: pedro }))).toBe(
      'accepted',
    )
    /* An outsider is not in the group at all. */
    expect(await refusal(as(yuri).command('answerSession', { ...answer, playerId: yuri }))).toBe(
      'forbidden',
    )
  })

  it('keeps the last organizer in place', async () => {
    expect(
      await refusal(api.command('removeMember', { membershipId: 'membership-quinta-leo' })),
    ).toBe('conflict')
    expect(
      await refusal(
        api.command('updateMember', { membershipId: 'membership-quinta-leo', role: 'member' }),
      ),
    ).toBe('conflict')
    await api.command('updateMember', { membershipId: 'membership-quinta-pedro', role: 'admin' })
    expect(
      await refusal(api.command('removeMember', { membershipId: 'membership-quinta-leo' })),
    ).toBe('accepted')
  })
})

describe('roster and entry policy', () => {
  async function roster() {
    const [sessions, attendances] = await Promise.all([
      api.list('sessions'),
      api.list('attendances'),
    ])
    const session = sessions.find((row) => row.id === seedIds.nextSession)
    if (!session) throw new Error('seed session missing')
    return rosterOf(
      session.capacity,
      attendances.filter((row) => row.sessionId === session.id),
    )
  }

  it('sends someone who drops out and returns to the end of the line', async () => {
    const answer = {
      attendanceId: 'unused',
      sessionId: seedIds.nextSession,
      playerId: 'player-gabriel',
    }
    expect((await roster()).confirmed[1]?.playerId).toBe('player-gabriel')
    await as('player-gabriel').command('answerSession', { ...answer, answer: 'out' })
    expect((await roster()).confirmed).toHaveLength(13)
    await as('player-gabriel').command('answerSession', { ...answer, answer: 'in' })
    const after = await roster()
    expect(after.confirmed).toHaveLength(14)
    expect(after.confirmed.at(-1)?.playerId).toBe('player-gabriel')
  })

  /*
   * Real API: only the payment provider's webhook, or an admin, records a Pix.
   * Here the player confirming their own Pix stands in for the webhook.
   */
  it('MOCK ONLY (self-confirmed Pix): holds a guest to the debt rule until they settle', async () => {
    const answer = {
      attendanceId: 'attendance-vini',
      sessionId: seedIds.nextSession,
      playerId: vini,
      answer: 'in' as const,
    }
    expect(await refusal(as(vini).command('answerSession', answer))).toBe('forbidden')
    await as(vini).command('registerPayment', {
      entryId: 'entry-vini',
      groupId: seedIds.group,
      playerId: vini,
      amount: 3000,
      method: 'pix',
    })
    expect(await refusal(as(vini).command('answerSession', answer))).toBe('accepted')
  })

  it('lets an admin put someone in regardless of the policy', async () => {
    const answer = {
      attendanceId: 'attendance-vini',
      sessionId: seedIds.nextSession,
      playerId: vini,
      answer: 'in' as const,
    }
    expect(await refusal(as(leo).command('answerSession', answer))).toBe('accepted')
  })

  it('does not let a player settle a debt in cash on their own word', async () => {
    const payment = { entryId: 'entry-vini', groupId: seedIds.group, playerId: vini, amount: 3000 }
    expect(await refusal(as(vini).command('registerPayment', { ...payment, method: 'cash' }))).toBe(
      'forbidden',
    )
  })
})

describe('invites', () => {
  const join: CommandInput<'joinByInvite'> = {
    inviteId: seedIds.invite,
    playerId: 'player-zeca',
    membershipId: 'membership-zeca',
    attendanceId: 'attendance-zeca',
    name: 'Zeca',
    goalkeeper: false,
    answer: 'in',
    phoneConfirmed: false,
  }

  /*
   * Real API: joining returns a guest session bound to that browser, and later
   * answers carry it. Here the unclaimed profile itself is the credential.
   */
  it('MOCK ONLY: a link-in guest joins and re-answers with no actor at all', async () => {
    await as(undefined).command('joinByInvite', join)
    const player = (await api.list('players')).find((row) => row.id === 'player-zeca')
    expect(player?.account).toEqual({ kind: 'guest' })
    const membership = (await api.list('memberships')).find((row) => row.playerId === 'player-zeca')
    expect(membership).toMatchObject({ role: 'guest', invitedBy: leo })
    /* The same guest can change their answer from the link, still with no account. */
    expect(
      await refusal(
        as(undefined).command('answerSession', {
          attendanceId: 'unused',
          sessionId: seedIds.nextSession,
          playerId: 'player-zeca',
          answer: 'out',
        }),
      ),
    ).toBe('accepted')
  })

  it('refuses a closed invite, and a phone invite without the code step', async () => {
    expect(
      await refusal(
        as(undefined).command('joinByInvite', { ...join, inviteId: seedIds.expiredInvite }),
      ),
    ).toBe('conflict')
    expect(
      await refusal(
        as(undefined).command('joinByInvite', { ...join, inviteId: seedIds.groupInvite }),
      ),
    ).toBe('forbidden')
    expect(
      await refusal(
        as(undefined).command('joinByInvite', {
          ...join,
          inviteId: seedIds.groupInvite,
          sessionId: seedIds.nextSession,
          phoneConfirmed: true,
        }),
      ),
    ).toBe('accepted')
  })

  it('does not let a stranger answer for an account holder without a session', async () => {
    expect(
      await refusal(
        as(undefined).command('answerSession', {
          attendanceId: 'unused',
          sessionId: seedIds.nextSession,
          playerId: pedro,
          answer: 'out',
        }),
      ),
    ).toBe('forbidden')
  })
})

describe('match log', () => {
  const at = '2026-11-20T00:10:00.000Z'

  it('is append-only: undo and attribution are new events, and the score is a projection', async () => {
    await api.command('saveTeams', {
      sessionId: seedIds.nextSession,
      teams: [
        { teamId: 'team-a', name: 'Azul', kit: 'blue', playerIds: [leo, pedro] },
        {
          teamId: 'team-b',
          name: 'Laranja',
          kit: 'orange',
          playerIds: ['player-rafa', 'player-caio'],
        },
      ],
    })
    await api.command('startSession', { sessionId: seedIds.nextSession })
    await api.command('startSessionMatch', {
      matchId: 'match-x',
      sessionId: seedIds.nextSession,
      homeTeamId: 'team-a',
      awayTeamId: 'team-b',
      at,
    })
    const stamp = { matchId: 'match-x', at }
    await api.command('recordGoal', { ...stamp, eventId: 'g1', seq: 0, teamId: 'team-a' })
    await api.command('recordGoal', { ...stamp, eventId: 'g2', seq: 1, teamId: 'team-b' })
    await api.command('recordGoal', { ...stamp, eventId: 'g3', seq: 2, teamId: 'team-a' })
    await api.command('voidEvent', { ...stamp, eventId: 'v1', seq: 3, targetId: 'g2' })
    await api.command('attributeGoal', {
      ...stamp,
      eventId: 'v2',
      seq: 4,
      targetId: 'g1',
      goalId: 'g1-scored',
      scorerId: pedro,
    })

    const events = (await api.list('matchEvents')).filter((event) => event.matchId === 'match-x')
    /* Nothing was edited or deleted: all six events are still there. */
    expect(events).toHaveLength(6)
    const match = (await api.list('matches')).find((row) => row.id === 'match-x')
    if (!match) throw new Error('match missing')
    expect(scoreOf(match, events)).toEqual({ home: 2, away: 0 })
    /* The attributed goal kept its place: it is still the first effective event. */
    expect(effectiveEvents(events)[0]).toMatchObject({ id: 'g1-scored', scorerId: pedro })
  })

  it('refuses match events from someone who does not operate the board', async () => {
    const goal = { eventId: 'g', matchId: 'match-1-1', at, seq: 99, teamId: 'team-1-blue' }
    expect(await refusal(as(pedro).command('recordGoal', goal))).toBe('forbidden')
    expect(await refusal(as(leo).command('recordGoal', goal))).toBe('accepted')
  })
})

describe('ledger', () => {
  it('is append-only: a reversal cancels an entry, once', async () => {
    async function owed(): Promise<number> {
      const nando = (await api.list('players')).find((row) => row.id === 'player-nando')
      if (!nando) throw new Error('seed player missing')
      return balances(await api.list('ledger')).get(nando.id) ?? 0
    }
    expect(await owed()).toBe(12000)
    await api.command('reverseEntry', { entryId: 'rev-1', targetId: 'charge-month-nando' })
    expect(await owed()).toBe(0)
    expect(
      await refusal(
        api.command('reverseEntry', { entryId: 'rev-2', targetId: 'charge-month-nando' }),
      ),
    ).toBe('conflict')
    expect(
      await refusal(api.command('reverseEntry', { entryId: 'rev-3', targetId: 'rev-1' })),
    ).toBe('conflict')
  })

  it('charges drop-ins present at a session exactly once', async () => {
    async function count(): Promise<number> {
      const ledger = await api.list('ledger')
      return ledger.filter(
        (entry) => entry.kind === 'charge' && entry.sessionId === seedIds.nextSession,
      ).length
    }
    await api.command('chargeDropIns', { sessionId: seedIds.nextSession })
    const first = await count()
    expect(first).toBeGreaterThan(0)
    await api.command('chargeDropIns', { sessionId: seedIds.nextSession })
    expect(await count()).toBe(first)
  })
})

describe('sessions', () => {
  it('finishing opens one best-player poll and closes the session to answers', async () => {
    await api.command('finishSession', { sessionId: seedIds.nextSession, pollId: 'poll-x' })
    await api.command('finishSession', { sessionId: seedIds.nextSession, pollId: 'poll-y' })
    const polls = (await api.list('polls')).filter((poll) => poll.sessionId === seedIds.nextSession)
    expect(polls.map((poll) => poll.id)).toEqual(['poll-x'])
    expect(
      await refusal(
        as(pedro).command('answerSession', {
          attendanceId: 'unused',
          sessionId: seedIds.nextSession,
          playerId: pedro,
          answer: 'in',
        }),
      ),
    ).toBe('conflict')
  })

  it('accepting an applicant confirms them in that session and fills the call', async () => {
    await api.command('decideApplication', {
      callId: 'call-quinta-linha',
      playerId: yuri,
      decision: 'accepted',
      attendanceId: 'attendance-yuri',
    })
    const attendance = (await api.list('attendances')).find((row) => row.id === 'attendance-yuri')
    expect(attendance).toMatchObject({ playerId: yuri, answer: 'in' })
    const call = (await api.list('openCalls')).find((row) => row.id === 'call-quinta-linha')
    expect(call?.status).toBe('open')
  })
})

describe('management', () => {
  it('edits and cancels only scheduled sessions', async () => {
    await api.command('updateSession', { sessionId: seedIds.nextSession, capacity: 12 })
    const session = (await api.list('sessions')).find((row) => row.id === seedIds.nextSession)
    expect(session?.capacity).toBe(12)
    expect(
      await refusal(api.command('updateSession', { sessionId: seedIds.lastSession, capacity: 12 })),
    ).toBe('conflict')
    await api.command('cancelSession', { sessionId: seedIds.nextSession })
    expect(await refusal(api.command('cancelSession', { sessionId: seedIds.nextSession }))).toBe(
      'conflict',
    )
  })

  it('logs an override when an admin confirms someone the policy refuses, and only then', async () => {
    const answer = {
      attendanceId: 'attendance-o',
      sessionId: seedIds.nextSession,
      answer: 'in' as const,
    }
    /* Vini owes a drop-in: refused on his own, allowed through the admin. */
    await as(leo).command('answerSession', { ...answer, playerId: vini })
    /* Pedro meets the policy: confirming him is not an override. */
    await as(leo).command('answerSession', {
      ...answer,
      attendanceId: 'attendance-p',
      playerId: pedro,
    })
    const overrides = await api.list('overrides')
    expect(overrides).toHaveLength(1)
    expect(overrides[0]).toMatchObject({ playerId: vini, by: leo, unmet: ['noDebt'] })
  })

  it('removing a member keeps the player and their history', async () => {
    const before = (await api.list('matchEvents')).length
    await api.command('removeMember', { membershipId: 'membership-quinta-igor' })
    expect((await api.list('players')).some((row) => row.id === 'player-igor')).toBe(true)
    expect((await api.list('memberships')).some((row) => row.id === 'membership-quinta-igor')).toBe(
      false,
    )
    expect((await api.list('matchEvents')).length).toBe(before)
  })
})

describe('goal claims', () => {
  /* The oldest seeded sessions were logged as score only: goals with no scorer. */
  async function scoreOnlyGoal() {
    const [events, teams] = await Promise.all([api.list('matchEvents'), api.list('teams')])
    for (const event of events) {
      if (event.type !== 'goal' || event.scorerId !== undefined) continue
      /* Two ordinary members of the scoring team: the organizer could settle anything. */
      const lineup = (teams.find((row) => row.id === event.teamId)?.playerIds ?? []).filter(
        (playerId) => playerId !== leo,
      )
      const [scorer, mate] = lineup
      if (scorer && mate) return { goal: event, scorer, mate }
    }
    throw new Error('seed has no score-only goal')
  }
  const at = '2026-11-17T16:00:00.000Z'

  it('needs a teammate or the organizer to confirm, never the claimant', async () => {
    const { goal, scorer, mate } = await scoreOnlyGoal()
    const stamp = { matchId: goal.matchId, at }
    const claim = { ...stamp, eventId: 'c1', seq: 50, targetId: goal.id }

    expect(await refusal(as(yuri).command('claimGoal', { ...claim, eventId: 'c0' }))).toBe(
      'forbidden',
    )
    await as(scorer).command('claimGoal', claim)
    expect(await refusal(as(mate).command('claimGoal', { ...claim, eventId: 'c2', seq: 51 }))).toBe(
      'conflict',
    )

    const settle = { ...stamp, seq: 51, targetId: 'c1' }
    expect(await refusal(as(scorer).command('confirmClaim', { ...settle, eventId: 'k0' }))).toBe(
      'forbidden',
    )
    expect(await refusal(as(mate).command('rejectClaim', { ...settle, eventId: 'r0' }))).toBe(
      'forbidden',
    )
    await as(mate).command('confirmClaim', { ...settle, eventId: 'k1' })
    expect(
      await refusal(as(leo).command('rejectClaim', { ...settle, eventId: 'r1', seq: 52 })),
    ).toBe('conflict')

    /* The goal row is untouched; the claim and its confirmation were appended. */
    const events = await api.list('matchEvents')
    expect(events.find((event) => event.id === goal.id)).toEqual(goal)
    expect(events.filter((event) => event.id === 'c1' || event.id === 'k1')).toHaveLength(2)
  })
})

describe('charging', () => {
  it('charges a month once per monthly member, however often it is asked', async () => {
    async function charges(period: string): Promise<number> {
      const ledger = await api.list('ledger')
      return ledger.filter((entry) => entry.kind === 'charge' && entry.period === period).length
    }
    await api.command('chargeMonthly', { groupId: seedIds.group, period: '2026-12' })
    const first = await charges('2026-12')
    expect(first).toBeGreaterThan(5)
    await api.command('chargeMonthly', { groupId: seedIds.group, period: '2026-12' })
    expect(await charges('2026-12')).toBe(first)
    expect(
      await refusal(
        as(pedro).command('chargeMonthly', { groupId: seedIds.group, period: '2027-01' }),
      ),
    ).toBe('forbidden')
  })

  it('splits the court among those present to the centavo, and only once', async () => {
    await api.command('splitCourt', { sessionId: seedIds.nextSession })
    const ledger = await api.list('ledger')
    const shares = ledger.flatMap((entry) =>
      entry.kind === 'charge' &&
      entry.reason === 'courtSplit' &&
      entry.sessionId === seedIds.nextSession
        ? [entry.amount]
        : [],
    )
    expect(shares).toHaveLength(14)
    expect(shares.reduce((sum, share) => sum + share, 0)).toBe(30000)
    expect(await refusal(api.command('splitCourt', { sessionId: seedIds.nextSession }))).toBe(
      'conflict',
    )
  })
})

describe('knockout competitions', () => {
  const at = '2026-11-20T00:10:00.000Z'
  const cup: CommandInput<'createCompetition'> = {
    competitionId: 'cup-x',
    name: 'Copa Teste',
    format: 'society',
    template: 'cup',
    groupId: seedIds.group,
    teams: [
      { teamId: 'k1', name: 'Um', kit: 'blue' },
      { teamId: 'k2', name: 'Dois', kit: 'orange' },
      { teamId: 'k3', name: 'Tres', kit: 'green' },
    ],
  }
  async function cupMatches() {
    const matches = await api.list('matches')
    return matches.filter(
      (match) => match.context.kind === 'competition' && match.context.competitionId === 'cup-x',
    )
  }

  it('schedules only what is known, refuses a level finish, and advances the winner', async () => {
    await api.command('createCompetition', cup)
    /* Three teams in four places: the top seed has a bye, so one semi-final exists. */
    const [semi, ...others] = await cupMatches()
    expect(others).toHaveLength(0)
    if (!semi) throw new Error('semi-final missing')
    expect([semi.homeTeamId, semi.awayTeamId]).toEqual(['k2', 'k3'])

    await api.command('startMatch', { matchId: semi.id, at })
    expect(await refusal(api.command('finishMatch', { matchId: semi.id, at }))).toBe('conflict')
    await api.command('recordDecider', {
      eventId: 'd1',
      matchId: semi.id,
      at,
      seq: 0,
      teamId: 'k3',
    })
    await api.command('finishMatch', { matchId: semi.id, at })

    const final = (await cupMatches()).find((match) => match.id !== semi.id)
    expect(final).toMatchObject({ homeTeamId: 'k1', awayTeamId: 'k3', status: 'scheduled' })
    if (!final) throw new Error('final missing')

    await api.command('startMatch', { matchId: final.id, at })
    await api.command('recordGoal', { eventId: 'g1', matchId: final.id, at, seq: 0, teamId: 'k1' })
    await api.command('finishMatch', { matchId: final.id, at })
    const competition = (await api.list('competitions')).find((row) => row.id === 'cup-x')
    expect(competition?.status).toBe('finished')
    expect(await cupMatches()).toHaveLength(2)
  })

  it('only takes one of the two teams as the decider', async () => {
    await api.command('createCompetition', cup)
    const [semi] = await cupMatches()
    if (!semi) throw new Error('semi-final missing')
    expect(
      await refusal(
        api.command('recordDecider', { eventId: 'd1', matchId: semi.id, at, seq: 0, teamId: 'k1' }),
      ),
    ).toBe('invalid')
  })
})
