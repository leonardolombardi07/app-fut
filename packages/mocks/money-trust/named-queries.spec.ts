import {
  CompetitionId,
  GroupId,
  VenueId,
  groupTimeZone,
  presetFor,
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
    const limited = world.db.get('sessions', ids.ahead)?.capacity !== undefined
    expect(Object.keys(typeof row === 'object' && row !== null ? row : {}).sort()).toEqual(
      [
        'askerIn',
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
        'venueId',
      ].filter((key) => key !== 'capacity' || limited),
    )
    const totals = typeof row === 'object' && row !== null ? row : {}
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
  /* Two venues an outsider adds, one pinned near the Arena's city and one unpinned. */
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

  type Page = { body?: { result?: { venues?: { id: string }[]; nextCursor?: string | null } } }

  function venueIds(answer: unknown): string[] {
    return ((answer as Page).body?.result?.venues ?? []).map((venue) => venue.id)
  }

  function nextOf(answer: unknown): string | null | undefined {
    return (answer as Page).body?.result?.nextCursor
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

  it('finds by every word, accents and case aside', () => {
    const world = harness()
    withVenues(world)
    expect(venueIds(world.query('venueDirectory', { text: 'ARENINHA niterói' }, 'member'))).toEqual(
      ['venue-plain'],
    )
    expect(venueIds(world.query('venueDirectory', { text: 'tijuca campo' }, 'member'))).toEqual([
      'venue-pinned',
    ])
  })

  it('orders nearest first, venues with no pin after, and pages without repeats', () => {
    const world = harness()
    withVenues(world)
    const near = { lat: -22.921, lng: -43.231 }
    const first = world.query('venueDirectory', { near, limit: 1 }, 'member')
    expect(venueIds(first)).toEqual(['venue-pinned'])
    const cursor = nextOf(first)
    expect(cursor).not.toBeNull()
    const rest = world.query('venueDirectory', { near, limit: 10, cursor }, 'member')
    /* The Arena has no pin either: both unpinned ones come after, by name. */
    expect(venueIds(rest)).toEqual([ids.venue, 'venue-plain'])
    expect(nextOf(rest)).toBeNull()
  })

  it('leaves a deleted venue out', () => {
    const world = harness()
    withVenues(world)
    world.ok('deleteVenue', { venueId: 'venue-plain' }, 'outsider')
    expect(venueIds(world.query('venueDirectory', {}, 'member'))).not.toContain('venue-plain')
  })
})
