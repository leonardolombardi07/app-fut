import {
  CompetitionPoll,
  Instant,
  MatchEvent,
  Player,
  PlayerId,
  Poll,
  PollId,
  SessionId,
  presetFor,
  rowKey,
  toldResources,
  type ResourceName,
  type Row,
  type StageNames,
  type SubjectsAnswer,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { ballotsToRows } from '@repo/rules/ballots'
import { answerQueryBySubject } from '@repo/rules/query-subjects'
import { mockSubjectReader, mockSubjectSource } from '@repo/rules/subjects'
import { harness, ids, people, subjectEpoch, type Harness, type Person } from './fixture'

/*
 * Ballots as rows (C30.11). A poll that stores no array keeps one row per
 * voter in `ballots`; a ballot row never travels. Every reader is sent the
 * poll with their own ballot at most and the server's count, the same
 * whether its ballots are kept in its array or as rows, by any path: a whole
 * read, "since", a command's `wrote`, a history page, a named query. A vote
 * on a row poll writes its own row and leaves the poll as it was, so two
 * people voting at once never write the same row. The upgrade that moves the
 * arrays to rows changes nothing anyone is sent.
 */

const day = `day:${ids.live}`
const history = `history:${ids.group}`
const cup = 'cup:cup-award'

const readers = ['admin', 'member', 'monthly', 'guest', 'dropIn', 'outsider'] as const

const stageNames: StageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata-mata',
  playoff: 'Play-off',
  final: 'Final',
  swiss: 'Suico',
  doubleElimination: 'Dupla',
}

type Mode = 'array' | 'rows'

async function read(
  world: Harness,
  as: Person,
  subjects: { key: string; since?: number; access?: string }[],
): Promise<SubjectsAnswer> {
  const answered = await world.backend.subjects({ epoch: subjectEpoch, subjects }, people[as])
  if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
  return answered.body
}

async function whole(world: Harness, as: Person, key: string) {
  const [answer] = (await read(world, as, [{ key }])).subjects
  if (answer?.kind !== 'whole') return undefined
  return answer
}

/** An open best-goal poll on the day being played, with no vote yet, in the given mode. */
function openGoalPoll(world: Harness, mode: Mode): void {
  world.db.put(
    'polls',
    Poll.parse({
      id: 'poll-goal',
      sessionId: ids.live,
      kind: 'bestGoal',
      status: 'open',
      ...(mode === 'array' ? { votes: [] } : {}),
    }),
  )
  world.db.commit()
}

/** The day finishes and its ranked poll opens, in the given mode. */
function finished(world: Harness, mode: Mode): void {
  world.ok(
    'finishSession',
    { sessionId: ids.live, pollId: 'poll-best', courtEntryId: 'court-best' },
    'admin',
  )
  /* A day with a poll already gets no ranked one by itself: it opens here, as the first ballot would. */
  world.db.put(
    'polls',
    Poll.parse({
      id: 'poll-best',
      sessionId: ids.live,
      kind: 'bestPlayer',
      status: 'open',
      ...(mode === 'array' ? { ballots: [] } : {}),
    }),
  )
  world.db.commit()
}

/** The same votes, cast by command, in either mode. */
function voting(mode: Mode): Harness {
  const world = harness({ subjects: true, shared: true })
  world.at('2026-12-09T20:00:00.000Z')
  openGoalPoll(world, mode)
  world.ok('castVote', { pollId: 'poll-goal', choiceId: people.monthly }, 'member')
  world.ok('castVote', { pollId: 'poll-goal', choiceId: people.member }, 'admin')
  world.ok('castVote', { pollId: 'poll-goal', choiceId: people.member }, 'monthly')
  /* Taken back: the row goes, as the array entry would. */
  world.ok('castVote', { pollId: 'poll-goal', choiceId: null }, 'monthly')
  finished(world, mode)
  for (const [voter, ranking] of [
    ['member', [people.monthly, people.hired]],
    ['admin', [people.member]],
    ['monthly', [people.hired, people.member]],
  ] as const) {
    world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-best', ranking }, voter)
  }
  return world
}

function ballotRows(world: Harness): Row<'ballots'>[] {
  return world.db.rows('ballots')
}

/** Every resource an answer names, through all of its parts. */
function namedResources(answer: SubjectsAnswer): string[] {
  const names = new Set<string>()
  for (const subject of answer.subjects) {
    if (subject.kind === 'whole') for (const name of Object.keys(subject.rows)) names.add(name)
    if (subject.kind === 'since') {
      for (const name of Object.keys(subject.changed)) names.add(name)
      for (const name of Object.keys(subject.gone)) names.add(name)
    }
  }
  for (const name of Object.keys(answer.named)) names.add(name)
  return [...names].sort()
}

describe('ballots as rows (C30.11)', () => {
  it('writes a vote on a row poll as its own row and leaves the poll as it was', () => {
    const world = voting('rows')
    const goal = world.db.get('polls', 'poll-goal')
    expect(goal?.kind === 'bestGoal' ? goal.votes : 'not a goal poll').toBeUndefined()
    const best = world.db.get('polls', 'poll-best')
    expect(best?.kind === 'bestPlayer' ? best.ballots : 'not a ranked poll').toBeUndefined()
    expect(
      ballotRows(world)
        .map((row) => rowKey('ballots', row))
        .sort(),
    ).toEqual(
      [
        `poll-best:${people.admin}`,
        `poll-best:${people.member}`,
        `poll-best:${people.monthly}`,
        `poll-goal:${people.admin}`,
        `poll-goal:${people.member}`,
      ].sort(),
    )
    /* An array poll keeps writing its array: the learn release never splits a poll. */
    const kept = voting('array')
    expect(ballotRows(kept)).toEqual([])
    const keptGoal = kept.db.get('polls', 'poll-goal')
    expect(keptGoal?.kind === 'bestGoal' ? keptGoal.votes?.length : 0).toBe(2)
  })

  it('sends every reader the same poll whether its ballots are an array or rows, and never a ballot row', async () => {
    const array = voting('array')
    const rows = voting('rows')
    for (const as of readers) {
      for (const key of [day, history]) {
        const a = await whole(array, as, key)
        const r = await whole(rows, as, key)
        expect(r?.rows, `${key} as ${as}`).toEqual(a?.rows)
        expect(Object.keys(r?.rows ?? {}), `${key} as ${as}`).not.toContain('ballots')
      }
    }
    /* Each reader is sent their own ballot at most, as before. */
    const sent = (await whole(rows, 'member', day))?.rows.polls ?? []
    for (const row of sent) {
      const poll = Poll.parse(row)
      const voters =
        poll.kind === 'bestGoal'
          ? (poll.votes ?? []).map((vote) => vote.voterId)
          : (poll.ballots ?? []).map((ballot) => ballot.voterId)
      expect(voters).toEqual([people.member])
    }
  })

  it('tells a vote on a row poll as a change of its poll, to a device that holds the day', async () => {
    const world = voting('rows')
    const held = new Map<Person, { version: number; access: string }>()
    for (const as of readers) {
      const opened = await whole(world, as, day)
      if (opened !== undefined) held.set(as, { version: opened.version, access: opened.access })
    }
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-best', ranking: [people.hired] },
      'guest',
    )
    for (const [as, device] of held) {
      const answer = await read(world, as, [
        { key: day, since: device.version, access: device.access },
      ])
      expect(namedResources(answer), as).not.toContain('ballots')
      const [since] = answer.subjects
      if (since?.kind !== 'since') throw new Error(`${as}: ${String(since?.kind)}`)
      const polls = (since.changed.polls ?? []).map((row) => Poll.parse(row))
      expect(
        polls.map((poll) => poll.id),
        as,
      ).toEqual(['poll-best'])
      /* What it sends is what a whole read sends now. */
      const now = await whole(world, as, day)
      expect(polls, as).toEqual(
        (now?.rows.polls ?? []).flatMap((row) => {
          const poll = Poll.parse(row)
          return poll.id === 'poll-best' ? [poll] : []
        }),
      )
    }
  })

  it("answers a vote's sender with its poll, never the row it wrote", async () => {
    const world = voting('rows')
    /* One batch each: an outcome's poll is the poll as the batch answers, after all of its commands. */
    for (const [commandId, ranking] of [
      ['c-ballot', [people.member]],
      ['c-withdraw', []],
    ] as const) {
      const answered = await world.backend.executeBatch(
        {
          commands: [
            {
              name: 'submitBallot',
              commandId,
              input: { sessionId: ids.live, pollId: 'poll-best', ranking },
            },
          ],
        },
        people.dropIn,
      )
      if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
      const [outcome] = answered.body.outcomes
      if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
      for (const entry of outcome.wrote) {
        expect(Object.keys(entry.changed), entry.subject).not.toContain('ballots')
        expect(Object.keys(entry.gone), entry.subject).not.toContain('ballots')
      }
      const own = outcome.wrote.find((entry) => entry.subject === day)
      const polls = (own?.changed.polls ?? []).map((row) => Poll.parse(row))
      expect(polls.map((poll) => poll.id)).toEqual(['poll-best'])
      const sent = polls[0]
      const mine = sent?.kind === 'bestPlayer' ? (sent.ballots ?? []) : []
      expect(mine.map((ballot) => ballot.ranking)).toEqual(ranking.length === 0 ? [] : [ranking])
      /* What it sends is what a whole read sends now. */
      const now = (await whole(world, 'dropIn', day))?.rows.polls ?? []
      expect(polls).toEqual(
        now.map((row) => Poll.parse(row)).filter((poll) => poll.id === 'poll-best'),
      )
    }
    expect(ballotRows(world).some((row) => row.voterId === people.dropIn)).toBe(false)
  })

  it('counts a row poll in a named query as it counts an array poll', async () => {
    async function stats(world: Harness) {
      const log = world.subjectLog
      if (log === undefined) throw new Error('This world keeps no subjects')
      return await answerQueryBySubject(
        mockSubjectSource(world.db, log),
        mockSubjectReader(world.db, people.admin, Instant.parse(world.now().toISOString())),
        'groupStats',
        { groupId: ids.group, detail: 'players' },
        null,
        world.now(),
      )
    }
    const array = voting('array')
    const rows = voting('rows')
    for (const world of [array, rows]) world.ok('closePoll', { pollId: 'poll-best' }, 'admin')
    const a = await stats(array)
    const r = await stats(rows)
    expect(r.status).toBe(200)
    expect(r.status === 200 ? r.body : undefined).toEqual(a.status === 200 ? a.body : undefined)
  })

  it("writes a championship award's ballot as a row and sends the cup as an array poll would", async () => {
    /** A group's championship just finished: one game, won, its sides answered by the rosters. */
    /** `opened`: no vote stored yet, so the first ballot opens it (row shape 16). */
    function cupWorld(mode: Mode | 'opened'): Harness {
      const world = harness({ subjects: true, shared: true })
      const fit = presetFor('knockout', 4, stageNames)
      if (!fit.fits) throw new Error('A knockout of four fits')
      world.ok(
        'createCompetition',
        {
          competitionId: 'cup-award',
          name: 'Copa',
          format: 'society',
          groupId: ids.group,
          startsAt: '2026-12-01T09:00',
          endsAt: '2026-12-30T18:00',
          stages: fit.stages,
          teams: ['a', 'b', 'c', 'd'].map((team) => ({ teamId: `cup-award-${team}`, name: team })),
        },
        'admin',
      )
      const created = world.db.get('competitions', 'cup-award')
      if (created === undefined) throw new Error('The championship was not created')
      const squads: Record<string, string[]> = {
        'cup-award-a': [people.member, people.monthly],
        'cup-award-b': [people.hired, people.dropIn],
        'cup-award-c': [people.guest],
        'cup-award-d': [people.teen],
      }
      world.db.put('competitions', {
        ...created,
        teams: created.teams.map((team) => ({
          ...team,
          lineup: {
            ...team.lineup,
            bench: (squads[team.id] ?? []).map((id) => PlayerId.parse(id)),
          },
        })),
      })
      if (mode !== 'opened') {
        world.db.put(
          'competitionPolls',
          CompetitionPoll.parse({
            id: 'award-best',
            competitionId: 'cup-award',
            award: 'bestPlayer',
            ...(mode === 'array' ? { ballots: [] } : {}),
          }),
        )
      }
      world.db.commit()
      /* Each round won by its home side; any write to the championship settles it and draws the next. */
      for (let round = 0; round < 3; round += 1) {
        const at = Instant.parse(world.now().toISOString())
        for (const game of world.db.rows('matches')) {
          if (game.context.kind !== 'competition' || game.status === 'finished') continue
          if (game.context.competitionId !== 'cup-award') continue
          world.db.put('matches', { ...game, status: 'finished', startedAt: at, endedAt: at })
          world.db.put(
            'matchEvents',
            MatchEvent.parse({
              id: `goal-${game.id}`,
              matchId: game.id,
              at,
              seq: 0,
              recordedBy: people.admin,
              source: 'admin',
              status: 'official',
              type: 'goal',
              teamId: game.homeTeamId,
            }),
          )
        }
        world.db.commit()
        world.ok(
          'setCompetitionDescription',
          { competitionId: 'cup-award', description: `Round ${String(round)}` },
          'admin',
        )
      }
      expect(world.db.get('competitions', 'cup-award')?.status).toBe('finished')
      return world
    }
    function ballot(world: Harness, as: Person, ranking: readonly string[]) {
      world.ok(
        'submitCompetitionBallot',
        { competitionId: 'cup-award', pollId: 'award-best', award: 'bestPlayer', ranking },
        as,
      )
    }
    const array = cupWorld('array')
    const rows = cupWorld('rows')
    const opened = cupWorld('opened')
    /* What the member's device held before the votes. */
    const held = await whole(rows, 'member', cup)
    if (held === undefined) throw new Error('The member reads the cup')
    for (const world of [array, rows, opened]) {
      ballot(world, 'member', [people.hired])
      ballot(world, 'admin', [people.member, people.dropIn])
      ballot(world, 'hired', [people.monthly])
      /* Taken back: the row goes. */
      ballot(world, 'hired', [])
    }
    for (const world of [rows, opened]) {
      expect(world.db.get('competitionPolls', 'award-best')?.ballots).toBeUndefined()
      expect(
        ballotRows(world)
          .map((row) => rowKey('ballots', row))
          .sort(),
      ).toEqual([`award-best:${people.admin}`, `award-best:${people.member}`])
    }
    expect(ballotRows(array)).toEqual([])
    let reading = 0
    for (const as of readers) {
      const a = await whole(array, as, cup)
      const r = await whole(rows, as, cup)
      expect(r?.rows, as).toEqual(a?.rows)
      expect((await whole(opened, as, cup))?.rows, as).toEqual(a?.rows)
      expect(Object.keys(r?.rows ?? {}), as).not.toContain('ballots')
      if (r !== undefined) reading += 1
    }
    expect(reading).toBeGreaterThan(0)
    /* "Since" tells the votes as the poll, and brings the device to a whole read. */
    const answer = await read(rows, 'member', [
      { key: cup, since: held.version, access: held.access },
    ])
    expect(namedResources(answer)).not.toContain('ballots')
    const [since] = answer.subjects
    if (since?.kind !== 'since') throw new Error(String(since?.kind))
    expect(since.changed.competitionPolls).toEqual(
      (await whole(rows, 'member', cup))?.rows.competitionPolls,
    )
  })

  it('folds each poll its own ballot rows when a group has many row polls', async () => {
    /** A second day of the group, finished, with its own ranked poll and voter. */
    function withOtherDay(world: Harness, mode: Mode): void {
      const live = world.db.get('sessions', ids.live)
      if (live === undefined) throw new Error('The day being played')
      world.db.put('sessions', { ...live, id: SessionId.parse('session-other-day') })
      world.db.put(
        'polls',
        Poll.parse({
          id: 'poll-other-day',
          sessionId: 'session-other-day',
          kind: 'bestPlayer',
          status: 'closed',
          voices: 'two',
          ...(mode === 'array'
            ? {
                ballots: [
                  {
                    voterId: people.dropIn,
                    voice: 'player',
                    ranking: [people.guest],
                    at: '2026-12-08T22:00:00.000Z',
                  },
                ],
              }
            : {}),
        }),
      )
      if (mode === 'rows') {
        world.db.put('ballots', {
          kind: 'ranked',
          pollId: PollId.parse('poll-other-day'),
          context: { kind: 'session', sessionId: 'session-other-day' },
          voterId: PlayerId.parse(people.dropIn),
          voice: 'player',
          ranking: [PlayerId.parse(people.guest)],
          at: Instant.parse('2026-12-08T22:00:00.000Z'),
        } as Row<'ballots'>)
      }
      world.db.commit()
    }
    const array = voting('array')
    const rows = voting('rows')
    withOtherDay(array, 'array')
    withOtherDay(rows, 'rows')
    for (const as of readers) {
      for (const key of [day, 'day:session-other-day', history]) {
        expect((await whole(rows, as, key))?.rows, `${key} as ${as}`).toEqual(
          (await whole(array, as, key))?.rows,
        )
      }
    }
  })

  it("opens a day's poll with no array, at the day's end or by its first ballot, and every reader is sent what an array poll sends", async () => {
    /* The day's end opens it: a day with no poll yet. Its twin stores the same poll with an array. */
    function ending(mode: Mode): Harness {
      const world = harness({ subjects: true, shared: true })
      world.db.remove('polls', 'poll-live')
      world.db.commit()
      world.ok(
        'finishSession',
        { sessionId: ids.live, pollId: 'poll-best', courtEntryId: 'court-best' },
        'admin',
      )
      const poll = world.db.get('polls', 'poll-best')
      if (poll?.kind !== 'bestPlayer') throw new Error('The day end opened its ranked poll')
      if (mode === 'array') {
        world.db.put('polls', { ...poll, ballots: [] })
        world.db.commit()
      }
      return world
    }
    const ended = ending('rows')
    const endedArray = ending('array')
    /* The first ballot opens it: a day that ended with no poll (finished before polls opened by themselves). */
    const first = harness({ subjects: true, shared: true })
    const live = first.db.get('sessions', ids.live)
    if (live === undefined) throw new Error('The live day is there')
    first.db.put('sessions', { ...live, status: 'finished' })
    first.db.commit()
    expect(first.db.get('polls', 'poll-best')).toBeUndefined()
    /* An array poll opened by hand, as the first ballot's twin. */
    const array = harness({ subjects: true, shared: true })
    finished(array, 'array')
    for (const world of [ended, endedArray, first, array]) {
      for (const [voter, ranking] of [
        ['member', [people.monthly, people.hired]],
        ['admin', [people.member]],
      ] as const) {
        world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-best', ranking }, voter)
      }
    }
    for (const world of [ended, first]) {
      const stored = world.db.get('polls', 'poll-best')
      expect(stored?.kind === 'bestPlayer' ? stored.ballots : 'not a ranked poll').toBeUndefined()
      expect(
        ballotRows(world)
          .map((row) => rowKey('ballots', row))
          .sort(),
      ).toEqual([`poll-best:${people.admin}`, `poll-best:${people.member}`])
    }
    expect(ballotRows(array)).toEqual([])
    expect(ballotRows(endedArray)).toEqual([])
    for (const as of readers) {
      async function sent(world: Harness) {
        const answer = await whole(world, as, day)
        return (answer?.rows.polls ?? [])
          .map((row) => Poll.parse(row))
          .find((poll) => poll.id === 'poll-best')
      }
      if (as === 'admin') expect(await sent(ended), as).toBeDefined()
      expect(await sent(ended), as).toEqual(await sent(endedArray))
      expect(await sent(first), as).toEqual(await sent(array))
    }
  })

  it('stops the upgrade on a voter id with a colon, writing nothing', () => {
    const world = voting('array')
    const poll = world.db.get('polls', 'poll-best')
    if (poll?.kind !== 'bestPlayer') throw new Error('The ranked poll is there')
    world.db.put(
      'polls',
      Poll.parse({
        ...poll,
        ballots: [
          ...(poll.ballots ?? []),
          {
            voterId: 'p:odd',
            voice: 'player',
            ranking: [people.member],
            at: '2026-12-09T21:00:00.000Z',
          },
        ],
      }),
    )
    world.db.commit()
    const before = JSON.stringify([world.db.rows('polls'), world.db.rows('ballots')])
    expect(() => ballotsToRows(world.db)).toThrow(/colon.*poll-best p:odd/)
    expect(JSON.stringify([world.db.rows('polls'), world.db.rows('ballots')])).toBe(before)
  })

  it('moves every array to rows once, and changes nothing anyone is sent', async () => {
    const world = voting('array')
    const before = new Map<string, unknown>()
    for (const as of readers) {
      for (const key of [day, history])
        before.set(`${as} ${key}`, (await whole(world, as, key))?.rows)
    }
    const touched = ballotsToRows(world.db)
    world.db.commit()
    expect([...touched].sort()).toEqual(['ballots', 'polls'])
    for (const poll of world.db.rows('polls')) {
      expect(poll.kind === 'bestGoal' ? poll.votes : poll.ballots, poll.id).toBeUndefined()
    }
    expect(ballotRows(world)).toHaveLength(5)
    for (const as of readers) {
      for (const key of [day, history]) {
        expect((await whole(world, as, key))?.rows, `${as} ${key}`).toEqual(
          before.get(`${as} ${key}`),
        )
      }
    }
    /* Run again, it finds no array and touches nothing. */
    expect(ballotsToRows(world.db)).toEqual([])
    expect(ballotRows(world)).toHaveLength(5)
  })

  it("re-points a joined Player's ballot rows, and refuses the join when both voted in one poll", () => {
    function world(bothVoted: boolean): Harness {
      const made = harness({ shared: true })
      made.db.put(
        'players',
        Player.parse({
          id: 'p-twice',
          firstName: 'Ze',
          ageBand: 'adult',
          groupId: ids.group,
          standing: {
            kind: 'member',
            role: 'guest',
            billing: 'dropIn',
            joinedAt: '2026-12-01T12:00:00.000Z',
          },
        }),
      )
      made.db.put(
        'polls',
        Poll.parse({ id: 'poll-ahead', sessionId: ids.ahead, kind: 'bestGoal', status: 'open' }),
      )
      const voters = bothVoted ? ['p-twice', people.guest] : ['p-twice']
      for (const voter of voters) {
        made.db.put('ballots', {
          kind: 'choice',
          pollId: PollId.parse('poll-ahead'),
          context: { kind: 'session', sessionId: ids.ahead },
          voterId: PlayerId.parse(voter),
          choiceId: PlayerId.parse(people.member),
        } as Row<'ballots'>)
      }
      made.db.commit()
      return made
    }
    const joined = world(false)
    joined.ok('mergePlayers', { groupId: ids.group, keep: people.guest, merge: 'p-twice' }, 'admin')
    expect(ballotRows(joined).map((row) => rowKey('ballots', row))).toEqual([
      `poll-ahead:${people.guest}`,
    ])
    /* One human cannot vote twice in one poll: two who did are two people. */
    world(true).refused(
      'mergePlayers',
      { groupId: ids.group, keep: people.guest, merge: 'p-twice' },
      'admin',
      'conflict',
    )
  })

  it('tells a ballot row to the change feed as the polls, a name every build knows', () => {
    const told: ResourceName[] = toldResources(['ballots', 'sessions'])
    expect([...told].sort()).toEqual(['competitionPolls', 'polls', 'sessions'])
    expect(toldResources(['ledger'])).toEqual(['ledger'])
  })
})
