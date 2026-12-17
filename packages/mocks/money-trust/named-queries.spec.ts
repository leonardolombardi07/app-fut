import {
  CompetitionId,
  GroupId,
  Instant,
  VenueId,
  awardVote,
  competitionVoices,
  groupTimeZone,
  inviteCodeBytes,
  inviteCodeFrom,
  presetFor,
  queryNames,
  sourceQuery,
  trialCompetition,
  type Competition,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { harness, ids, people, type Harness, type Person } from './fixture'

/*
 * The named queries obey the read rules (`@repo/domain` `read-rules.ts`,
 * C24.20), run through the real handlers: a network card, an open call asked
 * for by id, a venue's agenda and an invite's own place are told only to whom
 * a rule lets read them; anyone else is answered as if the id were unknown.
 */

const group = ids.group

const call = {
  kind: 'session',
  callId: 'call-1',
  groupId: group,
  sessionId: ids.ahead,
  role: 'outfield',
  spots: 1,
  policy: { kind: 'open' },
}

const availability = {
  availabilityId: 'free',
  role: 'outfield',
  weekdays: [4],
  periods: ['evening'],
  area: 'Tijuca',
}

/** The players whose network cards a person is given, of those asked. */
function cardsFor(world: Harness, as: Person, asked: readonly Person[]): string[] {
  const response = world.query('networkCards', { playerIds: asked.map((who) => people[who]) }, as)
  if (!('body' in response) || !('result' in response.body)) return []
  const result: unknown = response.body.result
  const cards: unknown =
    typeof result === 'object' && result !== null ? Reflect.get(result, 'cards') : []
  return Array.isArray(cards)
    ? cards.flatMap((card: unknown) => {
        const id: unknown =
          typeof card === 'object' && card !== null ? Reflect.get(card, 'playerId') : undefined
        return typeof id === 'string' ? [id] : []
      })
    : []
}

/** The calls whose pelada `callSessions` told the asker of, of the one asked. */
function answered(world: Harness, as: Person): string[] {
  const response = world.query('callSessions', { callIds: [call.callId] }, as)
  if (!('body' in response) || !('result' in response.body)) return []
  const result: unknown = response.body.result
  const sessions: unknown =
    typeof result === 'object' && result !== null ? Reflect.get(result, 'sessions') : []
  return Array.isArray(sessions)
    ? sessions.flatMap((row: unknown) => {
        const id: unknown =
          typeof row === 'object' && row !== null ? Reflect.get(row, 'callId') : undefined
        return typeof id === 'string' ? [id] : []
      })
    : []
}

describe('a network card', () => {
  it('goes to the player and to their groups, not to anyone who asks by id', () => {
    const world = harness()
    expect(cardsFor(world, 'member', ['member'])).toEqual([people.member])
    expect(cardsFor(world, 'admin', ['member'])).toEqual([people.member])
    expect(cardsFor(world, 'outsider', ['member', 'admin'])).toEqual([])
    expect(cardsFor(world, 'otherAdmin', ['member'])).toEqual([])
  })

  it('goes to the organizers of a call the player answered, and no further', () => {
    const world = harness()
    world.ok('openCall', call, 'admin')
    expect(cardsFor(world, 'admin', ['outsider'])).toEqual([])
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    expect(cardsFor(world, 'admin', ['outsider'])).toEqual([people.outsider])
    /* A member who runs no calls, and an organizer elsewhere, are not given it. */
    expect(cardsFor(world, 'member', ['outsider'])).toEqual([])
    expect(cardsFor(world, 'otherAdmin', ['outsider'])).toEqual([])
  })

  it('goes to whoever runs calls once the player posts that they are free', () => {
    const world = harness()
    world.ok('postAvailability', availability, 'outsider')
    expect(cardsFor(world, 'otherAdmin', ['outsider'])).toEqual([people.outsider])
    /* Running no calls, the post opens nothing. */
    expect(cardsFor(world, 'member', ['outsider'])).toEqual([])
  })
})

describe('an open call asked for by id', () => {
  it('is told to its group, to whoever it names, and to whoever the feed offers it', () => {
    const world = harness()
    world.ok('openCall', call, 'admin')
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    for (const who of ['admin', 'member', 'outsider', 'otherAdmin'] as const) {
      expect(answered(world, who), who).toEqual([call.callId])
    }
  })

  it('is told to no one else once the feed stops offering it, and still to whoever answered', () => {
    const world = harness()
    world.ok('openCall', call, 'admin')
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    world.at('2026-12-18T12:00:00.000Z')
    expect(answered(world, 'otherAdmin')).toEqual([])
    expect(answered(world, 'outsider')).toEqual([call.callId])
    expect(answered(world, 'member')).toEqual([call.callId])
  })

  it("gives an outsider deciding only the call's own facts and the group's totals, never its record", () => {
    const world = harness()
    world.ok('openCall', call, 'admin')
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    const response = world.query('callSessions', { callIds: [call.callId] }, 'otherAdmin')
    expect(response).toMatchObject({ status: 200 })
    const told: unknown =
      'body' in response && 'result' in response.body ? response.body.result : undefined
    const sessions: unknown =
      typeof told === 'object' && told !== null ? Reflect.get(told, 'sessions') : undefined
    const listed: readonly unknown[] = Array.isArray(sessions) ? sessions : []
    const row = listed[0]
    /* The two totals that help decide (the owner, 2026-12-11): days played and people hired. */
    /* `capacity` only where the day has a limit. */
    /* `booked`: of the confirmed, how many hold a place through a call, a count like `confirmed` (C28.4). */
    const limited = world.db.get('sessions', ids.ahead)?.capacity !== undefined
    expect(Object.keys(typeof row === 'object' && row !== null ? row : {}).sort()).toEqual(
      [
        'askerIn',
        'booked',
        'callId',
        'capacity',
        'confirmed',
        'groupDays',
        'groupHired',
        'groupId',
        'matchMinutes',
        'playersPerTeam',
        'sessionId',
        'startsAt',
        'status',
        'timeZone',
        'venue',
        'venueId',
      ].filter((key) => key !== 'capacity' || limited),
    )
    const totals = typeof row === 'object' && row !== null ? row : {}
    /* Where it is played, as the directory tells anyone signed in (piece 9): its name and neighbourhood alone. */
    const venue: unknown = Reflect.get(totals, 'venue')
    expect(Object.keys(typeof venue === 'object' && venue !== null ? venue : {}).sort()).toEqual([
      'name',
      'neighborhood',
      'venueId',
    ])
    expect(typeof Reflect.get(totals, 'groupDays')).toBe('number')
    expect(typeof Reflect.get(totals, 'groupHired')).toBe('number')
    /* The group's clock, so a page across groups shows the day as the group does (C25.16): no secret. */
    expect(Reflect.get(totals, 'timeZone')).toBe(groupTimeZone(world.db.get('groups', group)))
  })
})

/** A championship of `ids.group`, at `ids.venue`, created and not yet published. */
function groupChampionship(world: Harness): Competition {
  const fit = presetFor('league', 4, {
    league: 'Liga',
    groups: 'Grupos',
    knockout: 'Mata',
    playoff: 'Play',
    final: 'Final',
    swiss: 'Suico',
    doubleElimination: 'Dupla',
  })
  if (!fit.fits) throw new Error('A league of four fits')
  const competition: Competition = {
    ...trialCompetition(fit.stages, 4),
    id: CompetitionId.parse('copa-g'),
    name: 'Copa do grupo',
    groupId: GroupId.parse(group),
    venueId: VenueId.parse(ids.venue),
  }
  world.db.put('competitions', competition)
  world.db.commit()
  return competition
}

describe("a group's championship page", () => {
  function status(world: Harness, address: string, as: Person | null): number {
    return world.query('championship', { competition: address }, as).status
  }

  it('is public only once its organizer publishes it, and shut again when the address goes', () => {
    const world = harness()
    const { id } = groupChampionship(world)
    expect(status(world, id, 'admin')).toBe(200)
    expect(status(world, id, 'member')).toBe(200)
    for (const as of ['outsider', 'otherAdmin', null] as const) {
      expect(status(world, id, as), String(as)).toBe(404)
    }
    world.ok('setCompetitionAddress', { competitionId: id, slug: 'copa-do-grupo' }, 'admin')
    for (const as of ['outsider', 'otherAdmin', null] as const) {
      expect(status(world, id, as), String(as)).toBe(200)
      expect(status(world, 'copa-do-grupo', as), String(as)).toBe(200)
    }
    world.ok('setCompetitionAddress', { competitionId: id, slug: null }, 'admin')
    for (const as of ['outsider', null] as const) {
      expect(status(world, id, as), String(as)).toBe(404)
      expect(status(world, 'copa-do-grupo', as), String(as)).toBe(404)
    }
    expect(status(world, 'copa-do-grupo', 'member')).toBe(200)
  })

  it("is named on a venue's agenda only to its group until published", () => {
    const world = harness()
    const { id } = groupChampionship(world)
    function names(as: Person): boolean {
      return JSON.stringify(world.query('venueAgenda', { venueId: ids.venue }, as)).includes(
        'Copa do grupo',
      )
    }
    expect(names('member')).toBe(true)
    expect(names('outsider')).toBe(false)
    world.ok('setCompetitionAddress', { competitionId: id, slug: 'copa-do-grupo' }, 'admin')
    expect(names('outsider')).toBe(true)
  })
})

describe("a venue's agenda", () => {
  it("tells a group's usual days only to its members", () => {
    const world = harness()
    function groupsFor(as: Person) {
      return world.query('venueAgenda', { venueId: ids.venue }, as)
    }
    expect(groupsFor('member')).toMatchObject({ status: 200 })
    expect(JSON.stringify(groupsFor('member'))).toContain(`slot-${group}`)
    const outside = groupsFor('outsider')
    expect(outside).toMatchObject({ status: 200 })
    /* Its peladas there still name the group, which stays, with no usual days. */
    expect(JSON.stringify(outside)).not.toContain(`slot-${group}`)
    expect(JSON.stringify(outside)).not.toContain(`slot-${ids.otherGroup}`)
  })
})

describe("a venue's own page", () => {
  /** What `venuePage` tells the asker, as plain values. */
  function page(world: Harness, as: Person, venueId: string = ids.venue): Record<string, unknown> {
    const response = world.query('venuePage', { venueId }, as)
    if (!('body' in response) || !('result' in response.body)) return {}
    const result: unknown = response.body.result
    return typeof result === 'object' && result !== null ? { ...result } : {}
  }

  it('says who may edit the venue exactly as the command decides', () => {
    const world = harness()
    /* An unclaimed venue: the admins of the groups that play there, both groups here. */
    for (const as of ['admin', 'otherAdmin'] as const) {
      expect(page(world, as), as).toMatchObject({ editable: true, manages: false, club: null })
    }
    for (const as of ['member', 'guest', 'outsider'] as const) {
      expect(page(world, as), as).toMatchObject({ editable: false, manages: false })
    }
    const edit = { venueId: ids.venue, name: 'Arena Nova', changeId: 'change-page-1' }
    world.refused('editVenue', { ...edit, changeId: 'change-page-0' }, 'member', 'forbidden')
    world.ok('editVenue', edit, 'admin')
    /* The edit and who made it, told to anyone signed in: the directory is everyone's. */
    const told = page(world, 'outsider')
    expect(Reflect.get(told.venue ?? {}, 'name')).toBe('Arena Nova')
    expect(JSON.stringify(told.changes)).toContain('change-page-1')
  })

  it('answers an unknown venue as no venue, and nobody signed out', () => {
    const world = harness()
    expect(page(world, 'admin', 'venue-none')).toMatchObject({
      venue: null,
      editable: false,
      changes: [],
      bookings: [],
    })
    expect(world.query('venuePage', { venueId: ids.venue }, null)).toMatchObject({ status: 401 })
  })
})

describe('the directory by id', () => {
  it('answers only the venues asked for, to anyone signed in', () => {
    const world = harness()
    world.ok(
      'createVenue',
      {
        venueId: 'venue-2',
        changeId: 'change-dir-1',
        name: 'Outra',
        neighborhood: 'Centro',
        city: 'Rio de Janeiro',
        courts: [{ id: 'court-2', name: 'Quadra', format: 'society' }],
      },
      'outsider',
    )
    const response = world.query('venueDirectory', { ids: ['venue-2'], limit: 1 }, 'member')
    expect(response).toMatchObject({ status: 200 })
    expect(JSON.stringify(response)).toContain('venue-2')
    expect(JSON.stringify(response)).not.toContain(ids.venue)
  })
})

describe("an invite's code", () => {
  it('opens a link by the long code a new build mints, and by the short one an older build minted', () => {
    const world = harness()
    const long = inviteCodeFrom(Array.from({ length: inviteCodeBytes }, (_, index) => index * 7))
    expect(long).toHaveLength(32)
    world.ok('createInvite', { inviteId: long, groupId: group, requires: 'nothing' }, 'admin')
    world.ok('createInvite', { inviteId: 'abcd0009', groupId: group, requires: 'nothing' }, 'admin')
    for (const inviteId of [long, 'abcd0009']) {
      expect(world.query('invite', { inviteId }, 'outsider')).toMatchObject({
        status: 200,
        body: { result: { state: 'open' } },
      })
    }
  })
})

describe("an invite's own place", () => {
  it('is told only for a player who is the asker', () => {
    const world = harness()
    world.ok('createInvite', { inviteId: 'abcd0001', groupId: group, requires: 'nothing' }, 'admin')
    world.ok(
      'joinByInvite',
      {
        inviteId: 'abcd0001',
        playerId: 'p-new',
        membershipId: 'm-p-new',
        attendanceId: 'a-p-new',
        firstName: 'Novo',
        goalkeeper: false,
        answer: 'in',
        sessionId: ids.ahead,
        phoneConfirmed: false,
      },
      null,
    )
    const input = { inviteId: 'abcd0001', playerId: 'p-new' }
    expect(world.backend.query('invite', input, 'p-new')).toMatchObject({
      body: { result: { session: { you: { status: 'confirmed' } } } },
    })
    const other = world.query('invite', input, 'outsider')
    expect(other).toMatchObject({ status: 200, body: { result: { state: 'open' } } })
    expect(JSON.stringify(other)).not.toContain('"you"')
  })
})

describe('the venue directory', () => {
  /* Two venues an outsider adds: the directory is everyone's, whoever added a venue. */
  function withVenues(world: Harness): void {
    const court = { id: 'court-a', name: 'Quadra A', format: 'society' }
    world.ok(
      'createVenue',
      {
        venueId: 'venue-pinned',
        changeId: 'change-pinned',
        name: 'Campo do Bairro',
        neighborhood: 'Tijuca',
        city: 'Rio de Janeiro',
        courts: [court],
        location: { lat: -22.92, lng: -43.23 },
      },
      'outsider',
    )
    world.ok(
      'createVenue',
      {
        venueId: 'venue-plain',
        changeId: 'change-plain',
        name: 'Areninha',
        neighborhood: 'Centro',
        city: 'Niteroi',
        courts: [court],
      },
      'outsider',
    )
  }

  type Page = { body?: { result?: { venues?: { id: string }[] } } }

  function venueIds(answer: unknown): string[] {
    return ((answer as Page).body?.result?.venues ?? []).map((venue) => venue.id)
  }

  it('is refused to a visitor and the same to every reader signed in', () => {
    const world = harness()
    withVenues(world)
    expect(world.query('venueDirectory', {}, null)).not.toMatchObject({ status: 200 })
    const member = world.query('venueDirectory', {}, 'member')
    expect(member).toMatchObject({ status: 200 })
    expect(world.query('venueDirectory', {}, 'outsider')).toEqual(member)
    expect(venueIds(member).sort()).toEqual([ids.venue, 'venue-pinned', 'venue-plain'].sort())
  })

  it('leaves a deleted venue out', () => {
    const world = harness()
    withVenues(world)
    world.ok('deleteVenue', { venueId: 'venue-plain' }, 'outsider')
    expect(venueIds(world.query('venueDirectory', {}, 'member'))).not.toContain('venue-plain')
  })
})

describe('contacts', () => {
  const groups = { channel: 'whatsapp', entry: { value: '5521911111111', audience: 'groups' } }
  const nobody = { channel: 'phone', entry: { value: '5521922222222', audience: 'nobody' } }
  const network = { channel: 'instagram', entry: { value: 'craque', audience: 'network' } }

  /** The channels of `whose` that `as` is told, or null when the answer leaves them out. */
  function channels(world: Harness, as: Person | null, whose: Person): string[] | null {
    const response = world.query('contacts', { playerIds: [people[whose]] }, as)
    const told: unknown =
      'body' in response && 'result' in response.body ? response.body.result : undefined
    const rows: unknown =
      typeof told === 'object' && told !== null ? Reflect.get(told, 'contacts') : undefined
    if (!Array.isArray(rows)) return null
    const row: unknown = rows.find(
      (each: unknown) =>
        typeof each === 'object' &&
        each !== null &&
        Reflect.get(each, 'playerId') === people[whose],
    )
    if (typeof row !== 'object' || row === null) return null
    const links: unknown = Reflect.get(row, 'links')
    if (!Array.isArray(links)) return null
    return links.map((link: unknown) =>
      typeof link === 'object' && link !== null ? String(Reflect.get(link, 'channel')) : '',
    )
  }

  it('is refused to a visitor', () => {
    const world = harness()
    world.ok('setContact', groups, 'member')
    expect(world.query('contacts', { playerIds: [people.member] }, null)).not.toMatchObject({
      status: 200,
    })
  })

  it('tells each channel only to its audience, and never who it is for', () => {
    const world = harness()
    for (const channel of [groups, nobody, network]) world.ok('setContact', channel, 'member')
    expect(channels(world, 'member', 'member')?.sort()).toEqual(['instagram', 'phone', 'whatsapp'])
    expect(channels(world, 'admin', 'member')?.sort()).toEqual(['instagram', 'whatsapp'])
    /* No group in common and no reason to read their card: not even what they show the network. */
    expect(channels(world, 'outsider', 'member')).toBeNull()
    expect(channels(world, 'otherAdmin', 'member')).toBeNull()
    expect(
      JSON.stringify(world.query('contacts', { playerIds: [people.member] }, 'admin')),
    ).not.toContain('audience')
  })

  it('opens what a player shows the network to the organizers of a call they answered', () => {
    const world = harness()
    world.ok('setContact', groups, 'outsider')
    world.ok('setContact', network, 'outsider')
    world.ok('openCall', call, 'admin')
    expect(channels(world, 'admin', 'outsider')).toBeNull()
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    expect(channels(world, 'admin', 'outsider')).toEqual(['instagram'])
    /* A member who runs no calls is not given it. */
    expect(channels(world, 'member', 'outsider')).toBeNull()
  })

  it('opens what a group is shown to a booked player and its organizers until the day ends', () => {
    const world = harness()
    world.ok('setContact', groups, 'outsider')
    world.ok('setContact', groups, 'admin')
    world.ok('openCall', call, 'admin')
    world.ok('applyToCall', { callId: call.callId }, 'outsider')
    expect(channels(world, 'admin', 'outsider')).toBeNull()
    world.ok(
      'decideApplication',
      {
        callId: call.callId,
        applicantId: people.outsider,
        decision: 'accepted',
        membershipId: 'm-call',
        teamId: 't-call',
        attendanceId: 'a-call',
      },
      'admin',
    )
    expect(channels(world, 'admin', 'outsider')).toEqual(['whatsapp'])
    expect(channels(world, 'outsider', 'admin')).toEqual(['whatsapp'])
    /* The pelada played and ended: the booking opens nothing any more. */
    world.ok('startSession', { sessionId: ids.ahead }, 'admin')
    world.ok(
      'finishSession',
      { sessionId: ids.ahead, pollId: 'poll', courtEntryId: 'court' },
      'admin',
    )
    expect(channels(world, 'admin', 'outsider')).toBeNull()
    expect(channels(world, 'outsider', 'admin')).toBeNull()
  })
})

describe("a championship's awards' vote closes by its days, written (C30.6)", () => {
  const finishedAt = '2026-12-10T20:00:00.000Z'
  const deadline = '2026-12-17T20:00:00.000Z'

  /** `groupChampionship` with its champion known at `finishedAt`; `ofNoGroup`, an open one. */
  function finished(world: Harness, ofNoGroup = false): Competition {
    const competition: Competition = {
      ...groupChampionship(world),
      status: 'finished',
      finishedAt: Instant.parse(finishedAt),
    }
    if (ofNoGroup) delete competition.groupId
    world.db.put('competitions', competition)
    world.db.commit()
    return competition
  }

  function voicesNow(world: Harness): ReturnType<typeof competitionVoices> {
    const competition = world.db.get('competitions', 'copa-g')
    if (competition === undefined) throw new Error('The championship is there')
    return competitionVoices(
      competition,
      world.db.get('groups', group),
      Instant.parse(world.now().toISOString()),
    )
  }

  it('is stamped at its deadline by a request of its group, once, counted with the same voices', () => {
    const world = harness()
    finished(world)
    world.at('2026-12-17T19:59:00.000Z')
    expect(world.backend.closeDuePolls(people.member)).toBe(0)
    expect(world.db.get('competitions', 'copa-g')?.voteClosedAt).toBeUndefined()
    world.at(deadline)
    const read = voicesNow(world)
    /* Nobody signed in, someone in no group of ours, another group's organizer: no write. */
    const untouched = world.snapshot()
    expect(world.backend.closeDuePolls(null)).toBe(0)
    for (const as of ['outsider', 'otherAdmin'] as const) {
      expect(world.backend.closeDuePolls(people[as]), as).toBe(0)
    }
    expect(world.snapshot()).toBe(untouched)
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    expect(world.db.get('competitions', 'copa-g')?.voteClosedAt).toBe(deadline)
    expect(voicesNow(world)).toEqual(read)
    /* Closed once: the next request writes nothing, and an organizer's close is refused. */
    const closed = world.snapshot()
    expect(world.backend.closeDuePolls(people.admin)).toBe(0)
    expect(world.snapshot()).toBe(closed)
    world.refused('closeCompetitionVote', { competitionId: 'copa-g' }, 'admin', 'conflict')
  })

  it('leaves a championship of no group read from its deadline, written by nobody', () => {
    const world = harness()
    finished(world, true)
    world.at(deadline)
    const untouched = world.snapshot()
    for (const as of Object.keys(people) as Person[]) {
      expect(world.backend.closeDuePolls(people[as]), as).toBe(0)
    }
    expect(world.snapshot()).toBe(untouched)
    const competition = world.db.get('competitions', 'copa-g')
    if (competition === undefined) throw new Error('The championship is there')
    expect(awardVote(competition, Instant.parse(deadline))).toEqual({ kind: 'closed' })
  })
})

describe("a page's copy of a query agents are offered", () => {
  /* What each copied query is asked here: a question with something to tell. */
  const asked: Record<string, object> = {
    findPeople: { groupId: group, text: 'Mem' },
    networkCards: { playerIds: [people.member, people.admin, people.outsider] },
    callSessions: { callIds: [call.callId] },
    callCompetitions: { callIds: [call.callId] },
    comingGames: {},
    groupMoney: { groupId: group },
    contacts: { playerIds: [people.member, people.admin] },
    venueDirectory: { ids: [ids.venue] },
    receipts: { groupId: group, ids: ['a-1'] },
    venuePage: { venueId: ids.venue },
    venueAgenda: { venueId: ids.venue },
    linkOffer: { invitationId: 'inv-1' },
    joinPreview: { groupId: group, keep: people.member, merge: people.guest },
    championship: { competition: 'cup-1' },
  }
  const copies = queryNames.filter((name) => sourceQuery(name) !== name)
  const readers: (Person | null)[] = [
    null,
    ...Object.keys(people).filter((key): key is Person => key in people),
  ]

  it('is answered exactly as its source, to every reader, refusals included', () => {
    const world = harness()
    world.ok('openCall', call, 'admin')
    expect(copies.length).toBeGreaterThan(0)
    /* How many readers each copy answered: the comparison is of answers, not only of refusals. */
    const answeredTo = new Map<string, number>()
    for (const copy of copies) {
      const source = queryNames.find((name) => name === sourceQuery(copy))
      const input = source === undefined ? undefined : asked[source]
      if (source === undefined || input === undefined) throw new Error(`No question for ${copy}`)
      const statuses = readers.map((as) => {
        const answer = world.query(copy, input, as)
        expect(answer, `${copy} as ${String(as)}`).toEqual(world.query(source, input, as))
        return answer.status
      })
      answeredTo.set(copy, statuses.filter((status) => status === 200).length)
    }
    expect(answeredTo.get('groupMoneyOnPage')).toBeGreaterThan(0)
    expect(answeredTo.get('receiptsOnPage')).toBeGreaterThan(0)
  })
})

describe("a pelada's preview by its id (C26.6b)", () => {
  /* Holding the link is the permission: everyone asks alike, signed out included. */
  const readers = [null, 'outsider', 'otherAdmin', 'member', 'teen', 'admin'] as const

  function preview(world: Harness, sessionId: string, as: Person | null) {
    return world.query('sessionPreview', { sessionId }, as)
  }

  it('tells anyone holding the link when and where, and nothing else', () => {
    const world = harness()
    world.ok('renameSession', { sessionId: ids.ahead, name: 'Racha secreto' }, 'admin')
    const told = {
      status: 200,
      body: {
        result: {
          startsAt: '2026-12-17T22:00:00.000Z',
          timeZone: groupTimeZone(undefined),
          durationMinutes: null,
          venue: { name: 'Arena', neighborhood: 'Tijuca' },
        },
      },
    }
    for (const as of readers) {
      const response = preview(world, ids.ahead, as)
      expect(response, String(as)).toEqual(told)
      /* No name, group, person, address or money: only the four facts above. */
      const said = JSON.stringify(response)
      for (const hidden of [
        'Racha secreto',
        'Quinta',
        group,
        ids.ahead,
        ...Object.values(people),
      ]) {
        expect(said, `${String(as)}: ${hidden}`).not.toContain(hidden)
      }
    }
  })

  it('follows the day when it is moved', () => {
    const world = harness()
    world.ok(
      'setSessionTiming',
      {
        sessionId: ids.ahead,
        before: { startsAt: '2026-12-17T22:00:00.000Z', durationMinutes: null },
        after: { startsAt: '2026-12-18T21:30:00.000Z', durationMinutes: 120 },
      },
      'admin',
    )
    expect(preview(world, ids.ahead, null)).toMatchObject({
      status: 200,
      body: { result: { startsAt: '2026-12-18T21:30:00.000Z', durationMinutes: 120 } },
    })
  })

  it('answers an unknown, a called-off and a removed pelada alike, with nothing', () => {
    const world = harness()
    const nothing = preview(world, 'session-none', null)
    expect(nothing).toMatchObject({ status: 404 })
    world.ok('cancelSession', { sessionId: ids.ahead }, 'admin')
    world.ok('deleteSession', { sessionId: ids.otherLive }, 'otherAdmin')
    for (const as of readers) {
      expect(preview(world, 'session-none', as), String(as)).toEqual(nothing)
      expect(preview(world, ids.ahead, as), String(as)).toEqual(nothing)
      expect(preview(world, ids.otherLive, as), String(as)).toEqual(nothing)
    }
  })
})
