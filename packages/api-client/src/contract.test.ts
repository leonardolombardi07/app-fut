import {
  AttachmentId,
  GroupId,
  LedgerEntryId,
  balances,
  paidCharges,
  effectiveEntries,
  positions,
  type Party,
  computeRecords,
  currentTallies,
  effectiveEvents,
  participantsOf,
  resourceNames,
  resources,
  emptyLineup,
  planOf,
  presetFor,
  PlayerId,
  rosterOf,
  scoreOf,
  type CommandInput,
  type CommandName,
  type MatchEvent,
  type PresetId,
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

/** A two-a-side team sheet. */
function sheet(
  id: string,
  kit: 'blue' | 'orange',
  first: string,
  second: string,
  bench: string[] = [],
): CommandInput<'startSessionMatch'>['home'] {
  return {
    id,
    name: kit === 'blue' ? 'Azul' : 'Laranja',
    kit,
    lineup: { formation: [1], slots: [first, second], bench },
  }
}

type BoardInput = NonNullable<CommandInput<'changeTeams'>['changes'][number]['after']>

/** A team sheet as a column of the board. */
function column(team: CommandInput<'startSessionMatch'>['home'], order = 0): BoardInput {
  return { ...team, order, cardOrder: [] }
}

/** Put teams on the board as they are now, whatever was there. */
async function setTeams(sessionId: string, next: BoardInput[]): Promise<void> {
  const current: BoardInput[] = (await api.list('teams'))
    .filter((team) => team.sessionId === sessionId)
    .map((row) => {
      const team: BoardInput & { sessionId?: string } = { ...row }
      delete team.sessionId
      return team
    })
  const ids = new Set([...current, ...next].map((team) => team.id))
  await api.command('changeTeams', {
    sessionId,
    changes: [...ids].map((teamId) => ({
      teamId,
      before: current.find((team) => team.id === teamId) ?? null,
      after: next.find((team) => team.id === teamId) ?? null,
    })),
  })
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
      from: 'player-nando',
      to: 'pot',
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
      playersPerTeam: 7,
      matchMinutes: 10,
    },
    setAttributes: {
      membershipId: 'membership-quinta-rafa',
      attributes: { pace: { kind: 'simple', value: 80 } },
    },
    setPlaystyles: { membershipId: 'membership-quinta-rafa', playstyles: ['maestro'] },
    setTie: { groupId: seedIds.group, a: 'player-rafa', b: 'player-caio', kind: 'together' },
    setGroupIdentity: {
      groupId: seedIds.group,
      name: 'Pelada da Quinta',
      icon: 'bolt',
      colour: '#0b6e4f',
    },
    setGroupDefaults: { groupId: seedIds.group, playersPerTeam: 8, venueId: 'venue-aterro' },
    setSessionRules: { sessionId: seedIds.nextSession, playersPerTeam: 6 },
    changeTeams: {
      sessionId: seedIds.nextSession,
      changes: [
        {
          teamId: 'team-change',
          before: null,
          after: column(sheet('team-change', 'blue', leo, pedro)),
        },
      ],
    },
    updatePlayerDetails: { playerId: 'player-rafa', country: 'PT' },
    saveTally: {
      tallyId: 'tally-new',
      sessionId: seedIds.nextSession,
      at: '2026-11-20T01:00:00.000Z',
      seq: 0,
      totalGoals: 3,
      scorers: [],
    },
    recordMatch: {
      matchId: 'match-new',
      sessionId: seedIds.nextSession,
      home: sheet('team-new-a', 'blue', leo, pedro),
      away: sheet('team-new-b', 'orange', 'player-rafa', 'player-caio'),
      at: '2026-11-20T01:00:00.000Z',
      keepAsTeams: true,
      goals: [],
    },
    startSessionMatch: {
      matchId: 'match-live',
      sessionId: seedIds.nextSession,
      home: sheet('team-live-a', 'blue', leo, pedro),
      away: sheet('team-live-b', 'orange', 'player-rafa', 'player-caio'),
      at: '2026-11-20T01:00:00.000Z',
      keepAsTeams: false,
    },
    discardMatch: { matchId: 'match-6-1' },
    recordSubstitution: {
      eventId: 'sub-new',
      matchId: 'match-6-1',
      at: '2026-11-20T01:00:00.000Z',
      seq: 90,
      teamId: 'team-6-blue',
      change: { kind: 'out', outId: pedro },
    },
    correctLineups: {
      matchId: 'match-6-1',
      at: '2026-11-20T01:00:00.000Z',
      seq: 91,
      changes: [
        {
          eventId: 'lineup-new',
          teamId: 'team-6-blue',
          lineup: { formation: [1], slots: [null, null], bench: [] },
        },
      ],
    },
    addCharge: {
      entryId: 'entry-new',
      groupId: seedIds.group,
      playerId: pedro,
      amount: 1000,
      reason: 'other',
    },
    startSession: { sessionId: seedIds.nextSession },
    renameSession: { sessionId: seedIds.nextSession, name: 'Final do ano' },
    openCall: {
      kind: 'session',
      callId: 'call-new',
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      role: 'outfield',
      spots: 1,
      policy: { kind: 'open' },
    },
    closeCall: { callId: 'call-quinta-goleiro' },
    inviteToCall: { callId: 'call-quinta-linha', playerId: 'player-otavio' },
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

describe('group identity', () => {
  async function group() {
    const found = (await api.list('groups')).find((row) => row.id === seedIds.group)
    if (!found) throw new Error('seed group missing')
    return found
  }

  it('changes only the fields sent, and null takes the icon or colour away', async () => {
    const before = await group()
    await api.command('setGroupIdentity', { groupId: seedIds.group, icon: 'crown' })
    expect(await group()).toMatchObject({ name: before.name, icon: 'crown' })
    expect((await group()).colour).toBe(before.colour)

    await api.command('setGroupIdentity', { groupId: seedIds.group, icon: null, colour: null })
    const cleared = await group()
    expect(cleared.name).toBe(before.name)
    expect('icon' in cleared).toBe(false)
    expect('colour' in cleared).toBe(false)
  })

  it('creates a group with its icon and colour, or with neither', async () => {
    const base = {
      format: 'society',
      playersPerTeam: 7,
      weekday: 2,
      startTime: '20:00',
      dropInFee: 2500,
      monthlyFee: 0,
      venueId: 'venue-aterro',
    } as const
    await api.command('createGroup', {
      ...base,
      groupId: 'group-look',
      membershipId: 'membership-look',
      name: 'Racha da Lua',
      icon: 'moon',
      colour: '#1f2a44',
    })
    await api.command('createGroup', {
      ...base,
      groupId: 'group-plain',
      membershipId: 'membership-plain',
      name: 'Racha Simples',
    })
    const groups = await api.list('groups')
    expect(groups.find((row) => row.id === 'group-look')).toMatchObject({
      icon: 'moon',
      colour: '#1f2a44',
    })
    const plain = groups.find((row) => row.id === 'group-plain')
    expect(plain && ('icon' in plain || 'colour' in plain)).toBe(false)
  })

  it('refuses a colour that is not #rrggbb and a name too short', async () => {
    const named = { groupId: seedIds.group, colour: 'red' }
    expect(
      await refusal(
        api.command('setGroupIdentity', named as unknown as CommandInput<'setGroupIdentity'>),
      ),
    ).toBe('invalid')
    expect(
      await refusal(api.command('setGroupIdentity', { groupId: seedIds.group, name: 'a' })),
    ).toBe('invalid')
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
      from: vini,
      to: 'pot',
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
    const payment = {
      entryId: 'entry-vini',
      groupId: seedIds.group,
      from: vini,
      to: 'pot',
      amount: 3000,
    }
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

  it('keeps a team colour on the board and in what a match remembers', async () => {
    const home = { ...sheet('team-a', 'blue', leo, pedro), colour: '#7b1530' }
    const away = sheet('team-b', 'orange', 'player-rafa', 'player-caio')
    await setTeams(seedIds.nextSession, [column(home), column(away, 1)])
    const stored = (await api.list('teams')).find((team) => team.id === 'team-a')
    expect(stored?.colour).toBe('#7b1530')
    expect(
      await refusal(
        setTeams(seedIds.nextSession, [column({ ...home, colour: 'vinho' }), column(away, 1)]),
      ),
    ).toBe('invalid')
    await api.command('startSession', { sessionId: seedIds.nextSession })
    await api.command('startSessionMatch', {
      matchId: 'match-c',
      sessionId: seedIds.nextSession,
      home,
      away,
      keepAsTeams: false,
      at,
    })
    const match = (await api.list('matches')).find((row) => row.id === 'match-c')
    expect(match?.context.kind === 'session' && match.context.sides.home.colour).toBe('#7b1530')
  })

  it('is append-only: undo and attribution are new events, and the score is a projection', async () => {
    const home = sheet('team-a', 'blue', leo, pedro)
    const away = sheet('team-b', 'orange', 'player-rafa', 'player-caio')
    await setTeams(seedIds.nextSession, [column(home), column(away, 1)])
    await api.command('startSession', { sessionId: seedIds.nextSession })
    await api.command('startSessionMatch', {
      matchId: 'match-x',
      sessionId: seedIds.nextSession,
      home,
      away,
      keepAsTeams: false,
      at,
    })
    const stamp = { matchId: 'match-x', at }
    await api.command('recordGoal', { ...stamp, eventId: 'g1', seq: 0, teamId: 'team-a' })
    await api.command('recordGoal', { ...stamp, eventId: 'g2', seq: 1, teamId: 'team-b' })
    await api.command('recordGoal', { ...stamp, eventId: 'g3', seq: 2, teamId: 'team-a' })
    await api.command('voidEvent', { ...stamp, eventId: 'v1', seq: 3, targetId: 'g2' })
    await api.command('amendGoal', {
      ...stamp,
      teamId: 'team-a',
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

describe('a session day', () => {
  const at = '2026-11-20T00:10:00.000Z'
  const sessionId = seedIds.nextSession
  const blue = sheet('team-a', 'blue', leo, pedro)
  const orange = sheet('team-b', 'orange', 'player-rafa', 'player-caio')
  const match = { sessionId, home: blue, away: orange, at, keepAsTeams: false }

  async function eventsOf(matchId: string): Promise<MatchEvent[]> {
    return (await api.list('matchEvents')).filter((event) => event.matchId === matchId)
  }

  it('names a day after it is played, and takes the name away again', async () => {
    const past = seedIds.lastSession
    async function nameOf(): Promise<string | undefined> {
      return (await api.list('sessions')).find((session) => session.id === past)?.name
    }
    await as(leo).command('renameSession', { sessionId: past, name: '  Final do ano ' })
    expect(await nameOf()).toBe('Final do ano')
    await as(leo).command('renameSession', { sessionId: past, name: null })
    expect(await nameOf()).toBeUndefined()
    expect(await refusal(as(leo).command('renameSession', { sessionId: past, name: '   ' }))).toBe(
      'invalid',
    )
  })

  it('never rewrites who played when teams are mixed or removed afterwards', async () => {
    await setTeams(sessionId, [column(blue), column(orange, 1)])
    await api.command('recordMatch', { ...match, matchId: 'm1', goals: [] })
    async function whoPlayed() {
      const rows = (await api.list('matches')).filter((row) => row.id === 'm1')
      return [...computeRecords(rows, new Map()).keys()].sort()
    }
    const before = await whoPlayed()
    expect(before).toEqual(['player-caio', leo, pedro, 'player-rafa'].sort())

    const mixed = [
      sheet('team-a', 'blue', 'player-bruno', 'player-hugo'),
      sheet('team-b', 'orange', 'player-lucas', 'player-juca'),
    ]
    await setTeams(
      sessionId,
      mixed.map((team, order) => column(team, order)),
    )
    expect(await whoPlayed()).toEqual(before)
    await setTeams(sessionId, [])
    expect((await api.list('teams')).filter((team) => team.sessionId === sessionId)).toEqual([])
    expect(await whoPlayed()).toEqual(before)
  })

  it('keeps claim rights with who played, not with who wears the bib now', async () => {
    const goals = [{ eventId: 'goal-m1', teamId: 'team-a' }]
    await api.command('recordMatch', { ...match, matchId: 'm1', keepAsTeams: true, goals })
    await setTeams(sessionId, [column(sheet('team-a', 'blue', 'player-bruno', 'player-hugo'))])
    const claim = { matchId: 'm1', at, seq: 1, targetId: 'goal-m1' }
    expect(
      await refusal(as('player-bruno').command('claimGoal', { ...claim, eventId: 'claim-b' })),
    ).toBe('forbidden')
    expect(await refusal(as(pedro).command('claimGoal', { ...claim, eventId: 'claim-p' }))).toBe(
      'accepted',
    )
  })

  it('lets anyone who was there claim a goal of a match with no lineups', async () => {
    const empty = { formation: [1], slots: [null, null], bench: [] }
    await api.command('recordMatch', {
      ...match,
      matchId: 'm1',
      home: { ...blue, lineup: empty },
      away: { ...orange, lineup: empty },
      goals: [{ eventId: 'goal-m1', teamId: 'team-a' }],
    })
    const claim = { matchId: 'm1', at, seq: 1, targetId: 'goal-m1', eventId: 'claim-r' }
    expect(await refusal(as('player-rafa').command('claimGoal', claim))).toBe('accepted')
  })

  it('records a result later, with no clock and no invented minute', async () => {
    await api.command('recordMatch', {
      ...match,
      matchId: 'm1',
      goals: [
        { eventId: 'g-a', teamId: 'team-a' },
        { eventId: 'g-b', teamId: 'team-a', scorerId: pedro },
        { eventId: 'g-c', teamId: 'team-b', minute: 4 },
      ],
    })
    const row = (await api.list('matches')).find((candidate) => candidate.id === 'm1')
    if (!row) throw new Error('match missing')
    expect(row).toMatchObject({ status: 'finished' })
    expect(row.startedAt).toBeUndefined()
    const events = await eventsOf('m1')
    expect(scoreOf(row, events)).toEqual({ home: 2, away: 1 })
    expect(events.map((event) => ('minute' in event ? event.minute : undefined))).toEqual([
      undefined,
      undefined,
      4,
    ])
  })

  it('refuses impossible matches, and writes nothing when it does', async () => {
    const clash = { ...match, away: sheet('team-b', 'orange', leo, 'player-caio'), goals: [] }
    expect(await refusal(api.command('recordMatch', { ...clash, matchId: 'bad-1' }))).toBe(
      'invalid',
    )
    const stranger = { ...match, away: sheet('team-b', 'orange', 'player-wesley', 'player-caio') }
    expect(
      await refusal(api.command('recordMatch', { ...stranger, matchId: 'bad-2', goals: [] })),
    ).toBe('invalid')
    const strayGoal = { ...match, matchId: 'bad-3', goals: [{ eventId: 'x', teamId: 'team-z' }] }
    expect(await refusal(api.command('recordMatch', strayGoal))).toBe('invalid')
    expect((await api.list('matches')).some((row) => row.id.startsWith('bad-'))).toBe(false)

    const doubled = column(sheet('team-a', 'blue', leo, leo))
    expect(await refusal(setTeams(sessionId, [doubled]))).toBe('invalid')
    expect(await refusal(setTeams(sessionId, [column({ ...blue, id: 'team-1-blue' })]))).toBe(
      'conflict',
    )
  })

  it('plays one match at a time and does not end the day under it', async () => {
    await api.command('startSessionMatch', { ...match, matchId: 'm1' })
    const session = (await api.list('sessions')).find((row) => row.id === sessionId)
    expect(session?.status).toBe('live')
    expect(await refusal(api.command('startSessionMatch', { ...match, matchId: 'm2' }))).toBe(
      'conflict',
    )
    expect(await refusal(api.command('finishSession', { sessionId, pollId: 'poll' }))).toBe(
      'conflict',
    )
  })

  it('after a mix, the teams follow the match', async () => {
    const third = { ...sheet('team-c', 'blue', pedro, 'player-hugo'), name: 'Verde' }
    await setTeams(sessionId, [column(third)])
    await api.command('startSessionMatch', { ...match, matchId: 'm1', keepAsTeams: true })
    const teams = (await api.list('teams')).filter((team) => team.sessionId === sessionId)
    expect(teams.find((team) => team.id === 'team-a')?.lineup.slots).toEqual([leo, pedro])
    expect(teams.find((team) => team.id === 'team-c')?.lineup.slots).toEqual([null, 'player-hugo'])
  })

  it('refuses an edit of a team someone else changed, whole, and reverses exactly', async () => {
    const was = column(blue)
    const other = column(orange, 1)
    await setTeams(sessionId, [was, other])
    const first = { ...was, name: 'Primeiro' }
    const change = { teamId: 'team-a', before: was, after: first }
    await api.command('changeTeams', { sessionId, changes: [change] })

    /* A second organizer, still looking at the old board, also edits another team. */
    const stale = {
      sessionId,
      changes: [
        { teamId: 'team-b', before: other, after: { ...other, name: 'Outro' } },
        { teamId: 'team-a', before: was, after: { ...was, name: 'Segundo' } },
      ],
    }
    expect(await refusal(api.command('changeTeams', stale))).toBe('conflict')
    async function names() {
      return (await api.list('teams'))
        .filter((team) => team.sessionId === sessionId)
        .map((team) => team.name)
        .sort()
    }
    expect(await names()).toEqual(['Laranja', 'Primeiro'])

    await api.command('changeTeams', {
      sessionId,
      changes: [{ teamId: 'team-a', before: first, after: was }],
    })
    expect(await names()).toEqual(['Azul', 'Laranja'])
  })

  it('refuses two teams in one bib, as when two organizers accept one suggestion', async () => {
    await setTeams(sessionId, [column(blue)])
    const second = column(sheet('team-z', 'blue', 'player-hugo', 'player-bruno'), 1)
    expect(
      await refusal(
        api.command('changeTeams', {
          sessionId,
          changes: [{ teamId: 'team-z', before: null, after: second }],
        }),
      ),
    ).toBe('conflict')
  })

  it('reopens an ended match, but not beside another', async () => {
    await api.command('startSessionMatch', { ...match, matchId: 'm1' })
    await api.command('finishMatch', { matchId: 'm1', at })
    await api.command('reopenMatch', { matchId: 'm1' })
    const row = (await api.list('matches')).find((candidate) => candidate.id === 'm1')
    expect(row).toMatchObject({ status: 'live' })
    expect(row?.endedAt).toBeUndefined()
    await api.command('finishMatch', { matchId: 'm1', at })
    await api.command('startSessionMatch', { ...match, matchId: 'm2' })
    expect(await refusal(api.command('reopenMatch', { matchId: 'm1' }))).toBe('conflict')
  })

  it('brings back a discarded match as it was', async () => {
    await api.command('recordMatch', { ...match, matchId: 'm1', goals: [] })
    await api.command('discardMatch', { matchId: 'm1' })
    await api.command('restoreMatch', { matchId: 'm1' })
    expect((await api.list('matches')).find((row) => row.id === 'm1')?.status).toBe('finished')
  })

  it('substitutes by appending, and never onto both sides', async () => {
    await api.command('startSessionMatch', { ...match, matchId: 'm1' })
    const stamp = { matchId: 'm1', at, teamId: 'team-a' }
    const onBothSides = {
      ...stamp,
      eventId: 's1',
      seq: 0,
      change: { kind: 'swap' as const, outId: pedro, inId: 'player-rafa' },
    }
    expect(await refusal(api.command('recordSubstitution', onBothSides))).toBe('invalid')
    await api.command('recordSubstitution', {
      ...stamp,
      eventId: 's2',
      seq: 1,
      minute: 6,
      change: { kind: 'swap', outId: pedro, inId: 'player-hugo' },
    })
    expect(await eventsOf('m1')).toMatchObject([{ type: 'substitution', minute: 6 }])
  })

  it('keeps every tally and refuses one that does not add up', async () => {
    const tally = { sessionId, at, totalGoals: 4, scorers: [{ playerId: pedro, goals: 2 }] }
    await api.command('saveTally', { ...tally, tallyId: 't1', seq: 0 })
    await api.command('saveTally', { ...tally, tallyId: 't2', seq: 1, totalGoals: 9 })
    const rows = (await api.list('tallies')).filter((row) => row.sessionId === sessionId)
    expect(rows).toHaveLength(2)
    expect(
      await refusal(api.command('saveTally', { ...tally, tallyId: 't3', seq: 2, totalGoals: 1 })),
    ).toBe('invalid')
  })

  it('takes a tally back without erasing it', async () => {
    const tally = { sessionId, at, totalGoals: 4, scorers: [] }
    await api.command('saveTally', { ...tally, tallyId: 't1', seq: 0 })
    const retraction = { ...tally, tallyId: 't2', seq: 1, retracted: true as const }
    expect(await refusal(api.command('saveTally', retraction))).toBe('invalid')
    await api.command('saveTally', { ...retraction, totalGoals: 0 })
    const rows = (await api.list('tallies')).filter((row) => row.sessionId === sessionId)
    expect(rows).toHaveLength(2)
    expect(currentTallies(rows).size).toBe(0)
  })

  it('corrects both sides at once, so two players can trade sides', async () => {
    await api.command('recordMatch', { ...match, matchId: 'm1', goals: [] })
    const traded = {
      matchId: 'm1',
      at,
      seq: 0,
      changes: [
        {
          eventId: 'l1',
          teamId: 'team-a',
          lineup: { ...blue.lineup, slots: [leo, 'player-caio'] },
        },
        {
          eventId: 'l2',
          teamId: 'team-b',
          lineup: { ...orange.lineup, slots: ['player-rafa', pedro] },
        },
      ],
    }
    expect(
      await refusal(
        api.command('correctLineups', { ...traded, changes: traded.changes.slice(0, 1) }),
      ),
    ).toBe('invalid')
    expect(await eventsOf('m1')).toEqual([])
    await api.command('correctLineups', traded)
    expect(await eventsOf('m1')).toHaveLength(2)
  })

  it('amends a goal once: two edits of one goal are not two goals', async () => {
    await api.command('recordMatch', {
      ...match,
      matchId: 'm1',
      goals: [{ eventId: 'g', teamId: 'team-a' }],
    })
    const edit = { matchId: 'm1', at, seq: 1, targetId: 'g', teamId: 'team-a', minute: 3 }
    await api.command('amendGoal', { ...edit, eventId: 'v', goalId: 'g2' })
    expect(await refusal(api.command('amendGoal', { ...edit, eventId: 'w', goalId: 'g3' }))).toBe(
      'conflict',
    )
    expect(effectiveEvents(await eventsOf('m1'))).toHaveLength(1)
  })

  it('stores one tie per pair, whichever way round, and removes it', async () => {
    const pair = { groupId: seedIds.group, a: 'player-rafa', b: 'player-edu' }
    async function count(): Promise<number> {
      const ties = await api.list('ties')
      return ties.filter((tie) => tie.a === 'player-edu' && tie.b === 'player-rafa').length
    }
    await api.command('setTie', { ...pair, kind: 'together' })
    await api.command('setTie', { ...pair, a: pair.b, b: pair.a, kind: 'apart' })
    expect(await count()).toBe(1)
    await api.command('setTie', { ...pair, kind: 'none' })
    expect(await count()).toBe(0)
  })

  it('takes only a court of the venue', async () => {
    const place = { venueId: 'venue-aterro', courtId: 'court-lagoa-1' }
    expect(await refusal(api.command('updateSession', { sessionId, place }))).toBe('invalid')
    await api.command('updateSession', { sessionId, place: { venueId: 'venue-lagoa' } })
    const session = (await api.list('sessions')).find((row) => row.id === sessionId)
    expect(session?.venueId).toBe('venue-lagoa')
    expect(session?.courtId).toBeUndefined()
  })
})

describe('undoing', () => {
  it('puts a removed member back exactly as they were', async () => {
    async function rafa() {
      const rows = await api.list('memberships')
      return rows.find((row) => row.id === 'membership-quinta-rafa')
    }
    const before = await rafa()
    await api.command('removeMember', { membershipId: 'membership-quinta-rafa' })
    expect(await rafa()).toBeUndefined()
    expect(
      await refusal(as(pedro).command('restoreMember', { membershipId: 'membership-quinta-rafa' })),
    ).toBe('forbidden')
    await as(leo).command('restoreMember', { membershipId: 'membership-quinta-rafa' })
    expect(await rafa()).toEqual(before)
  })

  it('takes a vote and a peer rating back', async () => {
    const vote = { pollId: 'poll-last-best-player', choiceId: null }
    await as(pedro).command('castVote', vote)
    const poll = (await api.list('polls')).find((row) => row.id === vote.pollId)
    expect(poll?.votes.some((row) => row.voterId === pedro)).toBe(false)

    const rated = { groupId: seedIds.group, playerId: 'player-rafa' }
    await as(pedro).command('ratePeer', { ...rated, value: null })
    const ratings = await api.list('peerRatings')
    expect(ratings.some((row) => row.raterId === pedro && row.playerId === rated.playerId)).toBe(
      false,
    )
  })

  it('lets only the player or their organizer set age and country', async () => {
    const details = { playerId: pedro, birthDate: '1998-04-02', country: 'BR' }
    expect(await refusal(as('player-rafa').command('updatePlayerDetails', details))).toBe(
      'forbidden',
    )
    expect(await refusal(as(pedro).command('updatePlayerDetails', details))).toBe('accepted')
    const future = { ...details, birthDate: '2030-01-01' }
    expect(await refusal(as(pedro).command('updatePlayerDetails', future))).toBe('invalid')
  })

  it('keeps foot, size and other positions, clears them with null, and refuses the main position', async () => {
    const facts = {
      playerId: pedro,
      foot: 'left',
      weakFoot: 3,
      heightCm: 180,
      otherPositions: ['defender'],
    } as const
    expect(await refusal(as(pedro).command('updatePlayerDetails', facts))).toBe('accepted')
    expect(
      await refusal(as(pedro).command('updatePlayerDetails', { playerId: pedro, heightCm: null })),
    ).toBe('accepted')
    const stored = (await api.list('players')).find((row) => row.id === pedro)
    expect(stored).toMatchObject({ foot: 'left', weakFoot: 3, otherPositions: ['defender'] })
    expect(stored?.heightCm).toBeUndefined()
    const main = stored?.position ?? 'forward'
    expect(
      await refusal(
        as(pedro).command('updatePlayerDetails', { playerId: pedro, otherPositions: [main] }),
      ),
    ).toBe('invalid')
  })

  it('stores playstyles once each, a few at most', async () => {
    const membershipId = 'membership-quinta-rafa'
    expect(
      await refusal(
        as(leo).command('setPlaystyles', { membershipId, playstyles: ['wall', 'wall'] }),
      ),
    ).toBe('invalid')
    expect(
      await refusal(
        as(leo).command('setPlaystyles', { membershipId, playstyles: ['wall', 'aerial'] }),
      ),
    ).toBe('accepted')
    const row = (await api.list('memberships')).find((membership) => membership.id === membershipId)
    expect(row?.playstyles).toEqual(['wall', 'aerial'])
  })
})

describe('two tabs on one storage', () => {
  it('see and keep the writes of each other', () => {
    let blob: string | null = null
    const storage = {
      load: () => blob,
      save(next: string) {
        blob = next
      },
    }
    function tab() {
      return createMockBackend({
        db: createDb({ seed: () => createSeed(new Date(fixedNow)), storage }),
        now: () => new Date(fixedNow),
        newId: id,
      })
    }
    const first = tab()
    const second = tab()
    function setCountry(backend: typeof first, playerId: string, country: string) {
      const body = { commandId: id(), input: { playerId, country } }
      return backend.execute('updatePlayerDetails', body, leo).status
    }
    expect(setCountry(first, 'player-igor', 'UY')).toBe(204)
    expect(setCountry(second, 'player-nando', 'PT')).toBe(204)
    /* A third, opened later, has both: the second did not overwrite the first. */
    const body = tab().list('players')
    if (body.status !== 200) throw new Error('list failed')
    const players = resources.players.array().parse(body.body.rows)
    expect(players.find((row) => row.id === 'player-igor')?.country).toBe('UY')
    expect(players.find((row) => row.id === 'player-nando')?.country).toBe('PT')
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
      membershipId: 'unused',
      teamId: 'unused',
    })
    const attendance = (await api.list('attendances')).find((row) => row.id === 'attendance-yuri')
    expect(attendance).toMatchObject({ playerId: yuri, answer: 'in' })
    const call = (await api.list('openCalls')).find((row) => row.id === 'call-quinta-linha')
    expect(call?.status).toBe('open')
  })
})

describe('discovery', () => {
  const ids = { attendanceId: 'attendance-x', membershipId: 'membership-x', teamId: 'team-x' }

  async function callOf(callId: string) {
    return (await api.list('openCalls')).find((row) => row.id === callId)
  }

  it('holds an outsider to the call policy with what the network knows of them', async () => {
    /* Zé has no confirmed phone; Wesley has one and six Sundays behind him. */
    const ze = 'player-ze'
    const wesley = 'player-wesley'
    expect(await refusal(as(ze).command('applyToCall', { callId: 'call-quinta-linha' }))).toBe(
      'forbidden',
    )
    expect(await refusal(as(wesley).command('applyToCall', { callId: 'call-quinta-linha' }))).toBe(
      'accepted',
    )
    const call = await callOf('call-quinta-linha')
    expect(call?.applications.at(-1)).toMatchObject({ playerId: wesley, status: 'pending' })
  })

  it('asks a team for its name on a call for teams, and only there', async () => {
    const wesley = 'player-wesley'
    expect(await refusal(as(wesley).command('applyToCall', { callId: 'call-verao-times' }))).toBe(
      'invalid',
    )
    expect(
      await refusal(
        as(wesley).command('applyToCall', { callId: 'call-domingo-linha', teamName: 'Time' }),
      ),
    ).toBe('invalid')
  })

  it('invites only someone who said they are free, and lets them answer', async () => {
    expect(
      await refusal(api.command('inviteToCall', { callId: 'call-quinta-goleiro', playerId: yuri })),
    ).toBe('forbidden')
    const davi = 'player-davi'
    await api.command('inviteToCall', { callId: 'call-quinta-goleiro', playerId: davi })
    /* The organizer cannot answer for them: it is the player's move. */
    expect(
      await refusal(
        api.command('decideApplication', {
          callId: 'call-quinta-goleiro',
          playerId: davi,
          decision: 'accepted',
          ...ids,
        }),
      ),
    ).toBe('conflict')
    await as(davi).command('answerInvitation', {
      callId: 'call-quinta-goleiro',
      accept: true,
      attendanceId: ids.attendanceId,
      membershipId: ids.membershipId,
    })
    const attendance = (await api.list('attendances')).find((row) => row.id === ids.attendanceId)
    expect(attendance).toMatchObject({ playerId: davi, sessionId: seedIds.nextSession })
    expect((await callOf('call-quinta-goleiro'))?.status).toBe('filled')
  })

  it('puts an accepted player on the championship team, as a guest of the group', async () => {
    await api.command('decideApplication', {
      callId: 'call-copa-botafogo',
      playerId: 'player-ze',
      decision: 'accepted',
      ...ids,
    })
    const competition = (await api.list('competitions')).find(
      (row) => row.id === seedIds.competition,
    )
    const team = competition?.teams.find((row) => row.id === 'cup-botafogo')
    expect(team?.lineup.bench).toContain('player-ze')
    const membership = (await api.list('memberships')).find((row) => row.id === ids.membershipId)
    expect(membership).toMatchObject({ groupId: seedIds.group, role: 'guest' })
  })

  it('enters an accepted team with its captain, and the championship gives it games', async () => {
    await api.command('decideApplication', {
      callId: 'call-verao-times',
      playerId: 'player-renan',
      decision: 'accepted',
      ...ids,
    })
    const competition = (await api.list('competitions')).find((row) => row.id === seedIds.summerCup)
    const team = competition?.teams.find((row) => row.id === ids.teamId)
    expect(team).toMatchObject({ name: 'Leme Society' })
    expect(team?.lineup.bench).toEqual(['player-renan'])
    const games = (await api.list('matches')).filter(
      (match) => match.homeTeamId === ids.teamId || match.awayTeamId === ids.teamId,
    )
    expect(games.length).toBeGreaterThan(0)
  })

  it('never matches a minor across groups', async () => {
    const kaua = 'player-kaua'
    expect(
      await refusal(
        as(kaua).command('postAvailability', {
          availabilityId: 'available-kaua',
          role: 'outfield',
          weekdays: [6],
          periods: ['morning'],
          area: 'Tijuca',
        }),
      ),
    ).toBe('forbidden')
    expect(await refusal(as(kaua).command('applyToCall', { callId: 'call-quinta-linha' }))).toBe(
      'forbidden',
    )
    expect(
      await refusal(
        as(leo).command('inviteToCall', { callId: 'call-quinta-linha', playerId: kaua }),
      ),
    ).toBe('forbidden')
  })

  it('opens calls for a championship team or for new teams, while teams can still join', async () => {
    const base = { groupId: seedIds.group, spots: 1, policy: { kind: 'open' } as const }
    expect(
      await refusal(
        api.command('openCall', {
          ...base,
          kind: 'competitionTeam',
          callId: 'call-urca',
          competitionId: seedIds.competition,
          teamId: 'cup-urca',
          role: 'goalkeeper',
        }),
      ),
    ).toBe('accepted')
    expect(
      await refusal(
        api.command('openCall', {
          ...base,
          kind: 'competitionTeam',
          callId: 'call-nobody',
          competitionId: seedIds.competition,
          teamId: 'no-such-team',
          role: 'goalkeeper',
        }),
      ),
    ).toBe('invalid')
    /* A knockout is drawn from the teams it starts with: nobody new joins. */
    expect(
      await refusal(
        api.command('openCall', {
          ...base,
          kind: 'competitionEntry',
          callId: 'call-ko',
          competitionId: seedIds.knockout,
        }),
      ),
    ).toBe('conflict')
  })

  it('writes the new team into the championship history', async () => {
    await api.command('decideApplication', {
      callId: 'call-verao-times',
      playerId: 'player-renan',
      decision: 'accepted',
      ...ids,
    })
    const log = (await api.list('competitionLog')).filter(
      (row) => row.competitionId === seedIds.summerCup,
    )
    expect(log.at(-1)).toMatchObject({ body: { kind: 'teams' }, teams: [ids.teamId] })
  })

  it('lets the invited player say no, which closes nothing', async () => {
    await as('player-tiago').command('answerInvitation', {
      callId: 'call-domingo-goleiro',
      accept: false,
      attendanceId: ids.attendanceId,
      membershipId: ids.membershipId,
    })
    const call = await callOf('call-domingo-goleiro')
    expect(call?.status).toBe('open')
    expect(call?.applications[0]).toMatchObject({ playerId: 'player-tiago', status: 'declined' })
  })

  it('keeps one post per person, and only its author withdraws it', async () => {
    const otavio = 'player-otavio'
    await as(otavio).command('postAvailability', {
      availabilityId: 'available-new',
      role: 'goalkeeper',
      weekdays: [4, 0, 4],
      periods: ['evening', 'morning'],
      area: 'Botafogo',
    })
    const posts = (await api.list('availabilities')).filter((row) => row.playerId === otavio)
    expect(posts.map((row) => [row.id, row.status])).toEqual([
      ['available-otavio', 'withdrawn'],
      ['available-new', 'open'],
    ])
    expect(posts[1]).toMatchObject({ weekdays: [0, 4], periods: ['morning', 'evening'] })
    expect(
      await refusal(as(leo).command('withdrawAvailability', { availabilityId: 'available-new' })),
    ).toBe('forbidden')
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
    const [events, matches] = await Promise.all([api.list('matchEvents'), api.list('matches')])
    for (const event of events) {
      if (event.type !== 'goal' || event.scorerId !== undefined) continue
      /* Two ordinary members of the scoring team: the organizer could settle anything. */
      const match = matches.find((row) => row.id === event.matchId)
      if (match?.context.kind !== 'session') continue
      const side = event.teamId === match.homeTeamId ? 'home' : 'away'
      const lineup = participantsOf(match, [])[side].filter((playerId) => playerId !== leo)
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
    await api.command('splitCourt', { entryId: 'court-next', sessionId: seedIds.nextSession })
    const court = (await api.list('ledger')).find((entry) => entry.id === 'court-next')
    if (court?.kind !== 'expense') throw new Error('the court split is an expense')
    expect(court.paidBy).toBe('pot')
    expect(court.shares).toHaveLength(14)
    expect(court.shares.reduce((sum, share) => sum + share.amount, 0)).toBe(30000)
    expect(
      await refusal(
        api.command('splitCourt', { entryId: 'court-next-2', sessionId: seedIds.nextSession }),
      ),
    ).toBe('conflict')
  })
})

const stageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata-mata',
  playoff: 'Play-off',
  final: 'Final',
  swiss: 'Suíço',
  doubleElimination: 'Dupla eliminação',
}

function stagesOf(preset: PresetId, teams: number) {
  const fit = presetFor(preset, teams, stageNames)
  if (!fit.fits) throw new Error(`${preset} does not fit ${String(teams)}`)
  return fit.stages
}

describe('knockout competitions', () => {
  const at = '2026-11-20T00:10:00.000Z'
  const cup: CommandInput<'createCompetition'> = {
    competitionId: 'cup-x',
    name: 'Copa Teste',
    format: 'society',
    groupId: seedIds.group,
    stages: stagesOf('knockout', 3),
    teams: [
      { teamId: 'k1', name: 'Um', kit: 'blue' },
      { teamId: 'k2', name: 'Dois', kit: 'orange' },
      { teamId: 'k3', name: 'Tres', kit: 'green' },
    ],
  }
  async function cupMatches() {
    const matches = await api.list('matches')
    return matches.filter(
      (match) =>
        match.context.kind === 'competition' &&
        match.context.competitionId === 'cup-x' &&
        match.status !== 'discarded',
    )
  }

  it('schedules only what is known, waits for penalties, and advances the winner', async () => {
    await api.command('createCompetition', cup)
    /* Three teams in four places: the top seed has a bye, so one semi-final exists. */
    const [semi, ...others] = await cupMatches()
    expect(others).toHaveLength(0)
    if (!semi) throw new Error('semi-final missing')
    expect([semi.homeTeamId, semi.awayTeamId]).toEqual(['k2', 'k3'])

    await api.command('startMatch', { matchId: semi.id, at })
    /* A level game finishes: the tie waits for its decider. */
    await api.command('finishMatch', { matchId: semi.id, at })
    expect(await cupMatches()).toHaveLength(1)
    await api.command('recordDecider', {
      eventId: 'd1',
      matchId: semi.id,
      at,
      seq: 0,
      teamId: 'k3',
    })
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

  it('only takes one of the two teams as the decider, and never re-pairs a bracket by hand', async () => {
    await api.command('createCompetition', cup)
    const [semi] = await cupMatches()
    if (!semi) throw new Error('semi-final missing')
    expect(
      await refusal(
        api.command('recordDecider', { eventId: 'd1', matchId: semi.id, at, seq: 0, teamId: 'k1' }),
      ),
    ).toBe('invalid')
    const before = planOf(semi)
    expect(
      await refusal(
        api.command('planMatches', {
          competitionId: 'cup-x',
          changes: [{ matchId: semi.id, before, after: { ...before, homeTeamId: 'k1' } }],
        }),
      ),
    ).toBe('conflict')
  })

  it('refuses a format that cannot run, and outsiders', async () => {
    expect(
      await refusal(
        api.command('createCompetition', {
          ...cup,
          stages: [
            {
              ...stagesOf('knockout', 3)[0],
              entries: [{ kind: 'winners', stageId: 'nowhere' }],
            } as CommandInput<'createCompetition'>['stages'][number],
          ],
        }),
      ),
    ).toBe('invalid')
    expect(await refusal(as(yuri).command('createCompetition', cup))).toBe('forbidden')
  })
})

describe('managing a league', () => {
  const at = '2026-11-20T00:10:00.000Z'
  const league = seedIds.competition
  async function leagueMatches() {
    return (await api.list('matches')).filter(
      (match) => match.context.kind === 'competition' && match.context.competitionId === league,
    )
  }
  async function leagueTeams() {
    const competition = (await api.list('competitions')).find((row) => row.id === league)
    if (!competition) throw new Error('league missing')
    return competition.teams
  }
  const plan = {
    homeTeamId: 'cup-catete',
    awayTeamId: 'cup-lapa',
    round: 9,
    scheduledAt: '2026-12-01T22:00:00.000Z',
    courtId: 'court-aterro-2',
    postponed: null,
    refereeId: null,
  }

  it('adds, moves, postpones, re-pairs, discards and restores a game', async () => {
    const add = { matchId: 'extra', competitionId: league, stageId: 'liga', plan }
    expect(await refusal(as(pedro).command('scheduleCompetitionMatch', add))).toBe('forbidden')
    await as(leo).command('scheduleCompetitionMatch', add)
    const moved = {
      ...plan,
      awayTeamId: 'cup-gloria',
      scheduledAt: null,
      courtId: null,
      postponed: 'rain' as const,
    }
    await api.command('planMatches', {
      competitionId: league,
      changes: [{ matchId: 'extra', before: plan, after: moved }],
    })
    /* Someone else's edit is not overwritten by a stale one. */
    expect(
      await refusal(
        api.command('planMatches', {
          competitionId: league,
          changes: [{ matchId: 'extra', before: plan, after: plan }],
        }),
      ),
    ).toBe('conflict')
    const extra = (await leagueMatches()).find((match) => match.id === 'extra')
    expect(extra).toMatchObject({ awayTeamId: 'cup-gloria', status: 'scheduled' })
    expect(extra && planOf(extra)).toMatchObject({ scheduledAt: null, postponed: 'rain' })

    await api.command('discardMatch', { matchId: 'extra' })
    await api.command('restoreMatch', { matchId: 'extra' })
    expect((await leagueMatches()).find((match) => match.id === 'extra')?.status).toBe('scheduled')
  })

  it('postpones a whole round in one change, all or nothing', async () => {
    const round = (await leagueMatches()).filter(
      (match) =>
        match.status === 'scheduled' &&
        match.context.kind === 'competition' &&
        match.context.round === 3,
    )
    expect(round.length).toBeGreaterThan(1)
    const changes = round.map((match) => {
      const before = planOf(match)
      return {
        matchId: match.id,
        before,
        after: { ...before, scheduledAt: null, postponed: 'rain' as const },
      }
    })
    const [first] = changes
    if (!first) throw new Error('no game')
    /* One stale change refuses them all. */
    expect(
      await refusal(
        api.command('planMatches', {
          competitionId: league,
          changes: [...changes.slice(1), { ...first, before: { ...first.before, round: 1 } }],
        }),
      ),
    ).toBe('conflict')
    expect(
      (await leagueMatches()).filter((match) => planOf(match).postponed !== null),
    ).toHaveLength(0)
    await api.command('planMatches', { competitionId: league, changes })
    expect(
      (await leagueMatches()).filter((match) => planOf(match).postponed === 'rain'),
    ).toHaveLength(changes.length)
  })

  it('never re-pairs or moves a game that was played', async () => {
    const played = (await leagueMatches()).find((match) => match.status === 'finished')
    if (!played) throw new Error('no finished game')
    const before = planOf(played)
    expect(
      await refusal(
        api.command('planMatches', {
          competitionId: league,
          changes: [{ matchId: played.id, before, after: { ...before, scheduledAt: at } }],
        }),
      ),
    ).toBe('conflict')
  })

  it('records a W.O. that the table counts, and takes it back by voiding it', async () => {
    const game = (await leagueMatches()).find((match) => match.status === 'scheduled')
    if (!game) throw new Error('no game to play')
    const stamp = { matchId: game.id, at }
    await api.command('recordWalkover', { ...stamp, eventId: 'wo1', seq: 0, absent: 'away' })
    expect(
      await refusal(
        api.command('recordWalkover', { ...stamp, eventId: 'wo2', seq: 1, absent: 'home' }),
      ),
    ).toBe('conflict')
    await api.command('voidEvent', { ...stamp, eventId: 'v1', seq: 2, targetId: 'wo1' })
    await api.command('recordWalkover', { ...stamp, eventId: 'wo3', seq: 3, absent: 'home' })
    const events = (await api.list('matchEvents')).filter((event) => event.matchId === game.id)
    expect(events.map((event) => event.type)).toEqual(['walkover', 'void', 'walkover'])
  })

  it('takes a withdrawal as a ruling with a reason, and takes it back with another', async () => {
    const [first] = await leagueTeams()
    if (!first) throw new Error('teams missing')
    const withdrawal = {
      rulingId: 'r1',
      competitionId: league,
      reason: 'Desistiu por falta de jogadores',
      body: { kind: 'withdrawal' as const, teamId: first.id, rule: 'byHalf' as const },
    }
    expect(await refusal(as(pedro).command('issueRuling', withdrawal))).toBe('forbidden')
    await as(leo).command('issueRuling', withdrawal)
    expect(await refusal(api.command('issueRuling', { ...withdrawal, rulingId: 'r2' }))).toBe(
      'conflict',
    )
    await api.command('issueRuling', {
      rulingId: 'r3',
      competitionId: league,
      reason: 'Voltou',
      body: { kind: 'void', targetId: 'r1' },
    })
    expect((await api.list('rulings')).map((row) => row.body.kind)).toEqual(['withdrawal', 'void'])
    /* Nothing was deleted: every game is still there. */
    expect(
      (await leagueMatches()).filter((match) => match.homeTeamId === first.id).length,
    ).toBeGreaterThan(0)
  })

  it('moves a player between teams without rewriting who played', async () => {
    const [first, second] = await leagueTeams()
    if (!first || !second) throw new Error('teams missing')
    const played = (await leagueMatches()).find(
      (match) => match.status === 'finished' && match.homeTeamId === first.id,
    )
    if (!played) throw new Error('no game of the first team')
    const events = (await api.list('matchEvents')).filter((event) => event.matchId === played.id)
    const playedBefore = participantsOf(played, events)

    const mover = first.lineup.slots.find((slot) => slot !== null)
    if (!mover) throw new Error('empty team')
    await api.command('changeCompetitionTeams', {
      competitionId: league,
      changes: [
        {
          teamId: first.id,
          before: first,
          after: {
            ...first,
            lineup: {
              ...first.lineup,
              slots: first.lineup.slots.map((id) => (id === mover ? null : id)),
            },
          },
        },
        {
          teamId: second.id,
          before: second,
          after: {
            ...second,
            lineup: { ...second.lineup, bench: [...second.lineup.bench, mover] },
          },
        },
      ],
    })
    const after = (await leagueMatches()).find((match) => match.id === played.id)
    expect(after && participantsOf(after, events)).toEqual(playedBefore)
    expect(
      await refusal(
        api.command('changeCompetitionTeams', {
          competitionId: league,
          changes: [{ teamId: first.id, before: first, after: first }],
        }),
      ),
    ).toBe('conflict')
  })

  it('gives a team that joins late its games, and refuses removing a team that has games', async () => {
    const [first] = await leagueTeams()
    if (!first) throw new Error('teams missing')
    const before = (await leagueMatches()).length
    const newcomer = {
      ...first,
      id: 'cup-late',
      name: 'Tardios',
      lineup: emptyLineup(7),
      order: 6,
      cardOrder: [],
    }
    await api.command('changeCompetitionTeams', {
      competitionId: league,
      changes: [{ teamId: 'cup-late', before: null, after: newcomer }],
    })
    const games = await leagueMatches()
    expect(games.length - before).toBe(6)
    expect(
      games.filter((match) => match.homeTeamId === 'cup-late' || match.awayTeamId === 'cup-late'),
    ).toHaveLength(6)
    expect(
      await refusal(
        api.command('changeCompetitionTeams', {
          competitionId: league,
          changes: [{ teamId: first.id, before: first, after: null }],
        }),
      ),
    ).toBe('conflict')
  })

  it('adds a playoff after the league, and refuses dropping a stage that has played games', async () => {
    const competition = (await api.list('competitions')).find((row) => row.id === league)
    if (!competition) throw new Error('league missing')
    const withPlayoff = stagesOf('stateCup', 6)
    await api.command('changeStages', {
      competitionId: league,
      before: competition.stages,
      after: withPlayoff,
    })
    expect(
      await refusal(
        api.command('changeStages', {
          competitionId: league,
          before: withPlayoff,
          after: withPlayoff
            .slice(1)
            .map((stage) => ({ ...stage, entries: [{ kind: 'registered' as const }] })),
        }),
      ),
    ).toBe('conflict')
  })

  it('snapshots both teams when a game starts', async () => {
    const next = (await leagueMatches()).find((match) => match.status === 'scheduled')
    if (!next) throw new Error('no game to play')
    await api.command('startMatch', { matchId: next.id, at })
    const started = (await leagueMatches()).find((match) => match.id === next.id)
    expect(
      started?.context.kind === 'competition' && started.context.sides?.home.lineup,
    ).toBeTruthy()
  })
})

describe('championships in real life', () => {
  const at = '2026-11-20T00:10:00.000Z'
  const league = seedIds.competition
  async function competition(competitionId: string = league) {
    const row = (await api.list('competitions')).find((entry) => entry.id === competitionId)
    if (!row) throw new Error('competition missing')
    return row
  }
  async function games(competitionId: string = league) {
    return (await api.list('matches')).filter(
      (match) =>
        match.context.kind === 'competition' &&
        match.context.competitionId === competitionId &&
        match.status !== 'discarded',
    )
  }
  function settingsOf(row: Awaited<ReturnType<typeof competition>>) {
    return {
      matchMinutes: row.matchMinutes,
      restMinutes: row.restMinutes,
      timeZone: row.timeZone,
      discipline: row.discipline,
      registration: row.registration,
      availability: row.availability,
      referees: row.referees,
    }
  }

  it('refuses outsiders and plain members every organizer command', async () => {
    const row = await competition()
    const [game] = await games()
    const [team] = row.teams
    if (!game || !team) throw new Error('league missing')
    const before = planOf(game)
    const stamp = { matchId: game.id, at, seq: 0 }
    const attempts: (() => Promise<void>)[] = [
      () =>
        api.command('planMatches', {
          competitionId: league,
          changes: [{ matchId: game.id, before, after: before }],
        }),
      () => api.command('recordWalkover', { ...stamp, eventId: 'x1', absent: 'home' }),
      () => api.command('abandonMatch', { ...stamp, eventId: 'x2', decision: 'pending' }),
      () =>
        api.command('changeStages', {
          competitionId: league,
          before: row.stages,
          after: row.stages,
        }),
      () =>
        api.command('changeCompetitionTeams', {
          competitionId: league,
          changes: [{ teamId: team.id, before: team, after: team }],
        }),
      () =>
        api.command('changeCompetitionSettings', {
          competitionId: league,
          before: settingsOf(row),
          after: settingsOf(row),
        }),
      () =>
        api.command('createSeries', {
          seriesId: 's-x',
          name: 'Liga X',
          movement: 1,
          divisions: [league],
        }),
      () =>
        api.command('startSeason', {
          seriesId: seedIds.series,
          season: 2,
          divisions: [
            { competitionId: 'n1', name: 'Série A' },
            { competitionId: 'n2', name: 'Série B' },
          ],
        }),
    ]
    for (const [index, attempt] of attempts.entries()) {
      for (const who of [yuri, pedro]) {
        as(who)
        expect(await refusal(attempt()), `attempt ${String(index)} as ${who}`).toBe('forbidden')
      }
    }
  })

  it('keeps a history of what organizers did, with data and no text', async () => {
    const [game] = (await games()).filter((match) => match.status === 'scheduled')
    if (!game) throw new Error('no game')
    const before = planOf(game)
    await api.command('planMatches', {
      competitionId: league,
      changes: [
        { matchId: game.id, before, after: { ...before, scheduledAt: null, postponed: 'rain' } },
      ],
    })
    await api.command('recordWalkover', {
      eventId: 'h1',
      matchId: game.id,
      at,
      seq: 0,
      absent: 'away',
    })
    const log = (await api.list('competitionLog')).filter((row) => row.competitionId === league)
    expect(log.map((row) => row.body.kind)).toEqual(['created', 'planned', 'walkover'])
    expect(log[1]).toMatchObject({
      by: leo,
      body: { changes: [{ matchId: game.id, parts: ['time', 'postponed'] }] },
      teams: [game.homeTeamId, game.awayTeamId],
    })
  })

  it('abandons a game, then replays it as a new game for the same fixture', async () => {
    const [game] = (await games()).filter((match) => match.status === 'scheduled')
    if (!game) throw new Error('no game')
    const stamp = { matchId: game.id, at }
    expect(
      await refusal(
        api.command('abandonMatch', { ...stamp, eventId: 'a0', seq: 0, decision: 'pending' }),
      ),
    ).toBe('conflict')
    await api.command('startMatch', { matchId: game.id, at })
    await api.command('abandonMatch', {
      ...stamp,
      eventId: 'a1',
      seq: 1,
      decision: 'pending',
      minute: 30,
    })
    expect((await games()).find((match) => match.id === game.id)?.status).toBe('finished')
    await api.command('abandonMatch', { ...stamp, eventId: 'a2', seq: 2, decision: 'replay' })
    const again = (await games()).filter(
      (match) =>
        match.context.kind === 'competition' &&
        game.context.kind === 'competition' &&
        match.context.fixture === game.context.fixture,
    )
    expect(again).toHaveLength(2)
    expect(again.find((match) => match.id !== game.id)?.status).toBe('scheduled')
  })

  it('sends a resumed game back to the schedule with its score', async () => {
    const [game] = (await games()).filter((match) => match.status === 'scheduled')
    if (!game) throw new Error('no game')
    const stamp = { matchId: game.id, at }
    await api.command('startMatch', stamp)
    await api.command('recordGoal', { ...stamp, eventId: 'r1', seq: 0, teamId: game.homeTeamId })
    await api.command('abandonMatch', { ...stamp, eventId: 'r2', seq: 1, decision: 'resume' })
    const resumed = (await games()).find((match) => match.id === game.id)
    expect(resumed).toMatchObject({ status: 'scheduled' })
    expect(resumed?.scheduledAt).toBeUndefined()
  })

  it('changes settings compare-and-set, and refuses a stale edit', async () => {
    const row = await competition()
    const before = settingsOf(row)
    const after = {
      ...before,
      referees: [...before.referees, { id: 'ref-new', name: 'Novo Juiz', teamId: null }],
    }
    await api.command('changeCompetitionSettings', { competitionId: league, before, after })
    expect((await competition()).referees).toHaveLength(before.referees.length + 1)
    expect(
      await refusal(
        api.command('changeCompetitionSettings', { competitionId: league, before, after }),
      ),
    ).toBe('conflict')
    /* A referee who is not the competition's cannot be put on a game. */
    const [game] = (await games()).filter((match) => match.status === 'scheduled')
    if (!game) throw new Error('no game')
    const plan = planOf(game)
    expect(
      await refusal(
        api.command('planMatches', {
          competitionId: league,
          changes: [{ matchId: game.id, before: plan, after: { ...plan, refereeId: 'nobody' } }],
        }),
      ),
    ).toBe('invalid')
    await api.command('planMatches', {
      competitionId: league,
      changes: [{ matchId: game.id, before: plan, after: { ...plan, refereeId: 'ref-new' } }],
    })
  })

  it('closes registration: a newcomer needs a late-entry ruling, and no team joins', async () => {
    const row = await competition()
    const before = settingsOf(row)
    await api.command('changeCompetitionSettings', {
      competitionId: league,
      before,
      after: {
        ...before,
        registration: { closesAt: '2026-11-01T00:00:00.000Z', maxPlayers: 7, minPlayers: 3 },
      },
    })
    const team = row.teams.find((entry) => entry.id === 'cup-catete')
    if (!team) throw new Error('team')
    const slots = [...team.lineup.slots]
    slots[slots.indexOf(null)] = PlayerId.parse('player-tiago')
    const after = { ...team, lineup: { ...team.lineup, slots } }
    const change = { competitionId: league, changes: [{ teamId: team.id, before: team, after }] }
    expect(await refusal(api.command('changeCompetitionTeams', change))).toBe('conflict')
    await api.command('issueRuling', {
      rulingId: 'late',
      competitionId: league,
      reason: 'Inscrição atrasada aceita',
      body: { kind: 'lateEntry', teamId: team.id, playerId: 'player-tiago' },
    })
    await api.command('changeCompetitionTeams', change)
    const newcomer = { ...team, id: 'cup-late', name: 'Tardios', lineup: emptyLineup(7), order: 9 }
    expect(
      await refusal(
        api.command('changeCompetitionTeams', {
          competitionId: league,
          changes: [{ teamId: 'cup-late', before: null, after: newcomer }],
        }),
      ),
    ).toBe('conflict')
  })

  it('marks notices read for the player who looked', async () => {
    await as(pedro).command('markNoticesSeen', { competitionId: league })
    expect(await api.list('noticesSeen')).toEqual([
      expect.objectContaining({ competitionId: league, playerId: pedro, seenAt: fixedNow }),
    ])
  })

  it('starts the next season with the teams promotion and relegation send there', async () => {
    const input = {
      seriesId: seedIds.series,
      season: 2,
      divisions: [
        { competitionId: 'liga-a-2027', name: 'Série A 2027' },
        { competitionId: 'liga-b-2027', name: 'Série B 2027' },
      ],
    }
    await as(leo).command('startSeason', input)
    const top = await competition('liga-a-2027')
    const bottom = await competition('liga-b-2027')
    /* The first division sends its last team down; the second division's winner comes up. */
    expect(top.teams.map((team) => team.id)).toContain('lb-flamengo')
    expect(bottom.teams.map((team) => team.id)).toContain('la-cosme')
    expect(top.series).toMatchObject({ season: 2, division: 1 })
    expect(await games('liga-a-2027')).toHaveLength(6)
    expect(await refusal(api.command('startSeason', input))).toBe('conflict')
  })

  it('pairs a Swiss round only once the one before is complete', async () => {
    const swiss = await games(seedIds.swiss)
    const rounds = new Set(
      swiss.map((match) => (match.context.kind === 'competition' ? match.context.round : 0)),
    )
    expect([...rounds].sort()).toEqual([1, 2])
    expect(swiss.filter((match) => match.status === 'scheduled')).toHaveLength(4)
  })
})

describe('caixa', () => {
  const ball = {
    entryId: 'expense-test-ball',
    groupId: seedIds.group,
    title: 'Bola',
    category: 'equipment' as const,
    amount: 10000,
    paidBy: pedro,
    date: '2026-11-17',
    split: { method: 'equal' as const, among: [pedro, leo, 'player-joao'] },
  }

  async function position(party: string): Promise<number> {
    return positions(await api.list('ledger')).get(party as Party) ?? 0
  }

  it('records an expense split to the centavo, the payer owed by the others', async () => {
    const before = { pedro: await position(pedro), leo: await position(leo) }
    await api.command('recordExpense', ball)
    const row = (await api.list('ledger')).find((entry) => entry.id === ball.entryId)
    if (row?.kind !== 'expense') throw new Error('expected the expense')
    expect(row.shares.map((share) => share.amount)).toEqual([3334, 3333, 3333])
    expect(row.recordedBy).toBe(leo)
    expect((await position(pedro)) - before.pedro).toBe(-10000 + 3334)
    expect((await position(leo)) - before.leo).toBe(3333)
  })

  it('refuses a split that does not add up, or a party from outside the group', async () => {
    const shares = [
      { party: pedro, amount: 6000 },
      { party: leo, amount: 3000 },
    ]
    expect(
      await refusal(
        api.command('recordExpense', { ...ball, split: { method: 'amounts', shares } }),
      ),
    ).toBe('invalid')
    expect(
      await refusal(
        api.command('recordExpense', { ...ball, split: { method: 'equal', among: [yuri] } }),
      ),
    ).toBe('invalid')
  })

  it('edits an expense by replacing it, and refuses editing a version already replaced', async () => {
    await api.command('recordExpense', ball)
    const edit = { ...ball, entryId: 'expense-test-ball-2', amount: 9000, replacesId: ball.entryId }
    await api.command('recordExpense', edit)
    const effective = effectiveEntries(await api.list('ledger')).map((entry) => entry.id)
    expect(effective).toContain('expense-test-ball-2')
    expect(effective).not.toContain(ball.entryId)
    expect(
      await refusal(api.command('recordExpense', { ...edit, entryId: 'expense-test-ball-3' })),
    ).toBe('conflict')
  })

  it('lets members record what they paid only when the group allows it', async () => {
    expect(await refusal(as(pedro).command('recordExpense', ball))).toBe('forbidden')
    expect(
      await refusal(
        as(pedro).command('setLedgerSettings', {
          groupId: seedIds.group,
          settings: { recording: 'members', visibility: 'everything' },
        }),
      ),
    ).toBe('forbidden')
    await as(leo).command('setLedgerSettings', {
      groupId: seedIds.group,
      settings: { recording: 'members', visibility: 'everything' },
    })
    expect(await refusal(as(pedro).command('recordExpense', ball))).toBe('accepted')
    /* Not in someone else's name, and never with the group's money. */
    expect(
      await refusal(as(pedro).command('recordExpense', { ...ball, entryId: 'x-1', paidBy: leo })),
    ).toBe('forbidden')
    expect(
      await refusal(
        as(pedro).command('recordExpense', {
          ...ball,
          entryId: 'x-2',
          split: { method: 'equal', among: ['pot'] },
        }),
      ),
    ).toBe('forbidden')
    /* A member settles with another player on their word; with the pot, an organizer confirms. */
    const payment = { groupId: seedIds.group, from: pedro, amount: 2000, method: 'cash' as const }
    expect(
      await refusal(
        as(pedro).command('registerPayment', { ...payment, entryId: 'pay-1', to: leo }),
      ),
    ).toBe('accepted')
    expect(
      await refusal(
        as(pedro).command('registerPayment', { ...payment, entryId: 'pay-2', to: 'pot' }),
      ),
    ).toBe('forbidden')
    /* Members correct what they recorded, and nothing else. */
    expect(
      await refusal(
        as(pedro).command('reverseEntry', { entryId: 'rev-own', targetId: ball.entryId }),
      ),
    ).toBe('accepted')
    expect(
      await refusal(
        as(pedro).command('reverseEntry', { entryId: 'rev-other', targetId: 'expense-ball' }),
      ),
    ).toBe('forbidden')
  })

  it('refuses a payment from a party to itself', async () => {
    expect(
      await refusal(
        api.command('registerPayment', {
          entryId: 'pay-self',
          groupId: seedIds.group,
          from: 'pot',
          to: 'pot',
          amount: 100,
          method: 'cash',
        }),
      ),
    ).toBe('invalid')
  })

  it('keeps uploaded files and attaches them to entries of the same group', async () => {
    const bytes = new TextEncoder().encode('%PDF-1.4 comprovante')
    await api.upload({
      id: AttachmentId.parse('file-1'),
      groupId: GroupId.parse(seedIds.group),
      name: 'comprovante pix.pdf',
      contentType: 'application/pdf',
      bytes: bytes.buffer,
    })
    const row = (await api.list('attachments')).find((file) => file.id === 'file-1')
    expect(row).toMatchObject({
      name: 'comprovante pix.pdf',
      size: bytes.byteLength,
      uploadedBy: leo,
    })
    const read = await fetch(api.fileUrl(AttachmentId.parse('file-1')))
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(bytes)

    await api.command('registerPayment', {
      entryId: 'pay-with-file',
      groupId: seedIds.group,
      from: 'player-nando',
      to: 'pot',
      amount: 12000,
      method: 'pix',
      note: 'Pagou na saída',
      attachments: ['file-1'],
    })
    const payment = (await api.list('ledger')).find((entry) => entry.id === 'pay-with-file')
    expect(payment?.attachments).toEqual(['file-1'])
    expect(
      await refusal(
        api.command('registerPayment', {
          entryId: 'pay-missing-file',
          groupId: seedIds.group,
          from: 'player-nando',
          to: 'pot',
          amount: 100,
          method: 'pix',
          attachments: ['file-nope'],
        }),
      ),
    ).toBe('notFound')
    expect(
      await refusal(
        as(yuri).upload({
          id: AttachmentId.parse('file-2'),
          groupId: GroupId.parse(seedIds.group),
          name: 'x.pdf',
          contentType: 'application/pdf',
          bytes: bytes.buffer,
        }),
      ),
    ).toBe('forbidden')
  })

  it('charges a month again only for a fee that was reversed', async () => {
    await api.command('chargeMonthly', { groupId: seedIds.group, period: '2026-12' })
    const december = (await api.list('ledger')).filter(
      (entry) => entry.kind === 'charge' && entry.period === '2026-12',
    )
    const first = december[0]
    if (!first) throw new Error('expected December fees')
    await api.command('reverseEntry', { entryId: 'rev-dec', targetId: first.id })
    await api.command('chargeMonthly', { groupId: seedIds.group, period: '2026-12' })
    const after = (await api.list('ledger')).filter(
      (entry) => entry.kind === 'charge' && entry.period === '2026-12',
    )
    expect(after).toHaveLength(december.length + 1)
  })
})

describe('rateios', () => {
  const pool = {
    poolId: 'pool-test',
    groupId: seedIds.group,
    name: 'Viagem para Búzios',
    members: [leo, pedro],
  }
  const expense = {
    entryId: 'expense-pool',
    groupId: seedIds.group,
    category: 'other' as const,
    amount: 10000,
    paidBy: leo,
    date: '2026-11-17',
    poolId: 'pool-test',
  }

  it('keeps what is spent inside a rateio among its members', async () => {
    await api.command('createPool', pool)
    expect((await api.list('pools')).find((row) => row.id === 'pool-test')?.createdBy).toBe(leo)
    expect(
      await refusal(
        api.command('recordExpense', {
          ...expense,
          split: { method: 'equal', among: [leo, pedro] },
        }),
      ),
    ).toBe('accepted')
    expect(
      await refusal(
        api.command('recordExpense', {
          ...expense,
          entryId: 'expense-pool-2',
          split: { method: 'equal', among: [leo, 'player-joao'] },
        }),
      ),
    ).toBe('invalid')
    expect(
      await refusal(
        api.command('registerPayment', {
          entryId: 'pay-pool',
          groupId: seedIds.group,
          from: pedro,
          to: leo,
          amount: 5000,
          method: 'pix',
          poolId: 'pool-test',
        }),
      ),
    ).toBe('accepted')
  })

  it('lets organizers, or members when the group allows it, make and change rateios', async () => {
    expect(await refusal(as(pedro).command('createPool', { ...pool, poolId: 'pool-pedro' }))).toBe(
      'forbidden',
    )
    await as(leo).command('setLedgerSettings', {
      groupId: seedIds.group,
      settings: { recording: 'members', visibility: 'own' },
    })
    await as(pedro).command('createPool', { ...pool, poolId: 'pool-pedro' })
    expect(
      await refusal(
        as(pedro).command('editPool', { poolId: 'pool-pedro', name: 'Búzios', members: [pedro] }),
      ),
    ).toBe('accepted')
    /* Someone else's rateio is theirs to change, or an organizer's. */
    expect(
      await refusal(
        as(pedro).command('editPool', { poolId: 'pool-churrasco', name: 'X', members: [pedro] }),
      ),
    ).toBe('forbidden')
    expect(
      await refusal(
        as(leo).command('editPool', { poolId: 'pool-pedro', name: 'Búzios', members: [yuri] }),
      ),
    ).toBe('invalid')
  })
})

describe('marking fees paid', () => {
  it('marks a charge paid once, and unpaid again by reversing the payment', async () => {
    const payment = {
      groupId: seedIds.group,
      from: 'player-nando',
      to: 'pot',
      amount: 12000,
      settles: 'charge-month-nando',
    }
    await api.command('registerPayment', { ...payment, entryId: 'paid-nando' })
    expect(
      paidCharges(await api.list('ledger')).has(LedgerEntryId.parse('charge-month-nando')),
    ).toBe(true)
    expect(
      await refusal(api.command('registerPayment', { ...payment, entryId: 'paid-nando-2' })),
    ).toBe('conflict')
    expect(
      await refusal(
        api.command('registerPayment', {
          ...payment,
          entryId: 'paid-edu',
          settles: 'charge-month-edu',
        }),
      ),
    ).toBe('invalid')
    await api.command('reverseEntry', { entryId: 'unpaid-nando', targetId: 'paid-nando' })
    expect(
      paidCharges(await api.list('ledger')).has(LedgerEntryId.parse('charge-month-nando')),
    ).toBe(false)
  })
})
