import {
  PlayerId,
  TeamId,
  Venue,
  commands,
  emptyLineup,
  sessionMatchStarted,
  sessionMatchSize,
  VenueId,
  CourtId,
  dayVenueIds,
  type CommandInput,
  type DayToStart,
  type TeamSheet,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { harness, ids, people, type Harness } from './fixture'

/*
 * Starting and ending a pelada's game with no connection (C27.11): both wait
 * on the device and are sent, in the order they were tapped, with whatever
 * was logged in the game between them (architecture.md section 9). What the
 * rules decide, on the real handlers: the rows the device lays over at the
 * tap are the rows the API stores; a goal tapped in a game whose start was
 * still waiting lands after it; a command sent again changes nothing; a
 * start the API refuses (another game on, the day closed) writes nothing and
 * neither does anything logged in it; and ending a game moves no money and
 * opens no poll, so nothing of money rides the waiting path.
 */

const at = '2026-12-10T23:40:00.000Z'

function sheet(id: string, players: readonly string[]): TeamSheet {
  const lineup = emptyLineup(5)
  const slots = lineup.slots.map((slot, place) => {
    const player = players[place]
    return player === undefined ? slot : PlayerId.parse(player)
  })
  return { id: TeamId.parse(id), lineup: { ...lineup, slots } }
}

const blue = sheet('team-blue', [people.member, people.monthly])
const red = sheet('team-red', [people.hired, people.dropIn])

function start(matchId: string, keepAsTeams = false): CommandInput<'startSessionMatch'> {
  return { matchId, sessionId: ids.live, home: blue, away: red, at, keepAsTeams }
}

function goal(matchId: string, eventId: string) {
  return { eventId, matchId, at, seq: 0, teamId: blue.id }
}

/** The rows of the live day, as a device holding it would have them. */
function dayOf(world: Harness): DayToStart {
  const session = world.db.get('sessions', ids.live)
  if (session === undefined) throw new Error('No live day')
  return {
    session,
    group: world.db.get('groups', session.groupId),
    teams: world.db.rows('teams').filter((team) => team.sessionId === session.id),
    matches: world.db
      .rows('matches')
      .filter((row) => row.context.kind === 'session' && row.context.sessionId === session.id),
    venues: dayVenueIds(session).flatMap((id) => world.db.get('venues', id) ?? []),
  }
}

/** The live day with a second place, a campo court played eleven a side; the day plays 5 on its own. */
function withCampo(): Harness {
  const world = harness()
  world.db.put(
    'venues',
    Venue.parse({
      id: 'venue-campo',
      name: 'Campo',
      neighborhood: 'Tijuca',
      city: 'Rio de Janeiro',
      courts: [{ id: 'court-campo', name: 'Campo 1', format: 'campo' }],
    }),
  )
  const main = { venueId: ids.venue }
  world.ok(
    'setSessionPlaces',
    {
      sessionId: ids.live,
      before: { main, uses: [] },
      after: { main, uses: [{ venueId: 'venue-campo', courtIds: ['court-campo'] }] },
    },
    'admin',
  )
  return world
}

function onCampo(input: CommandInput<'startSessionMatch'>): CommandInput<'startSessionMatch'> {
  return {
    ...input,
    place: { venueId: VenueId.parse('venue-campo'), courtId: CourtId.parse('court-campo') },
  }
}

/** The command as a device holding `day` sends it: with the size it shows. */
function sentAsShown(
  input: CommandInput<'startSessionMatch'>,
  day: DayToStart,
): CommandInput<'startSessionMatch'> {
  return {
    ...input,
    playersPerTeam: sessionMatchSize(commands.startSessionMatch.input.parse(input), day),
  }
}

describe('a game started and ended with no connection', () => {
  it('is stored exactly as the device showed it at the tap, a mix of the teams included', () => {
    const world = harness()
    const input = start('game-1', true)
    const shown = sessionMatchStarted(commands.startSessionMatch.input.parse(input), dayOf(world))
    world.ok('startSessionMatch', input, 'admin')
    expect(world.db.get('matches', 'game-1')).toEqual(shown.match)
    for (const team of shown.teams) expect(world.db.get('teams', team.id)).toEqual(team)
    expect(world.db.rows('teams').filter((team) => team.sessionId === ids.live)).toHaveLength(
      shown.teams.length,
    )
  })

  it('is stamped with the size of the court it is played on, the same on the device and stored', () => {
    const world = withCampo()
    const campo = sentAsShown(onCampo(start('game-campo')), dayOf(world))
    const shown = sessionMatchStarted(commands.startSessionMatch.input.parse(campo), dayOf(world))
    world.ok('startSessionMatch', campo, 'admin')
    expect(world.db.get('matches', 'game-campo')).toEqual(shown.match)
    expect(world.db.get('matches', 'game-campo')?.context).toMatchObject({ playersPerTeam: 11 })
    world.ok('finishMatch', { matchId: 'game-campo', at }, 'admin')
    const home = sentAsShown(start('game-home'), dayOf(world))
    const atHome = sessionMatchStarted(commands.startSessionMatch.input.parse(home), dayOf(world))
    world.ok('startSessionMatch', home, 'admin')
    expect(world.db.get('matches', 'game-home')).toEqual(atHome.match)
    expect(world.db.get('matches', 'game-home')?.context).toMatchObject({ playersPerTeam: 5 })
  })

  it('refuses a game from a device that had not seen the new court, writing nothing', () => {
    /* The device holds the day with its new place but not that venue yet: it would show 5, the API 11. */
    const world = withCampo()
    const behind = { ...dayOf(world), venues: [] }
    const campo = sentAsShown(onCampo(start('game-campo')), behind)
    expect(campo.playersPerTeam).toBe(5)
    world.refused('startSessionMatch', campo, 'admin', 'conflict')
    const entered = { ...onCampo(start('game-entered')), playersPerTeam: 5, goals: [] }
    world.refused('recordMatch', entered, 'admin', 'conflict')
    world.ok('recordMatch', { ...entered, playersPerTeam: 11 }, 'admin')
    expect(world.db.get('matches', 'game-entered')?.context).toMatchObject({ playersPerTeam: 11 })
  })

  it('takes a goal tapped while its start waited, in order, and changes nothing when all is sent again', () => {
    /* The outbox sends them as tapped; a lost answer sends the same ids again. */
    const world = harness()
    world.ok('startSessionMatch', start('game-1'), 'admin', 'tap-start')
    world.ok('recordGoal', goal('game-1', 'e-1'), 'admin', 'tap-goal')
    world.ok('finishMatch', { matchId: 'game-1', at }, 'admin', 'tap-end')
    const played = world.snapshot()
    expect(world.db.get('matches', 'game-1')?.status).toBe('finished')
    expect(world.db.get('matchEvents', 'e-1')?.matchId).toBe('game-1')
    world.ok('startSessionMatch', start('game-1'), 'admin', 'tap-start')
    world.ok('recordGoal', goal('game-1', 'e-1'), 'admin', 'tap-goal')
    world.ok('finishMatch', { matchId: 'game-1', at }, 'admin', 'tap-end')
    expect(world.snapshot()).toBe(played)
  })

  it('refuses a start while another game is on, and everything logged in it, writing nothing', () => {
    /* Two organizers, one offline: the other's game started first on the server. */
    const world = harness()
    world.ok('startSessionMatch', start('game-online'), 'admin')
    world.refused('startSessionMatch', start('game-offline'), 'admin', 'conflict')
    world.refused('recordGoal', goal('game-offline', 'e-lost'), 'admin', 'notFound')
    world.refused('finishMatch', { matchId: 'game-offline', at }, 'admin', 'notFound')
    expect(world.db.get('matches', 'game-online')?.status).toBe('live')
  })

  it('refuses a start once the day was closed meanwhile, writing nothing', () => {
    const world = harness()
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
    world.refused('startSessionMatch', start('game-late'), 'admin', 'conflict')
  })

  it('ends a game without moving money or opening a poll: only the game changes', () => {
    const world = harness()
    world.ok('startSessionMatch', start('game-1'), 'admin')
    const ledger = JSON.stringify(world.ledger())
    const polls = JSON.stringify(world.db.rows('polls'))
    const session = JSON.stringify(world.db.get('sessions', ids.live))
    world.ok('finishMatch', { matchId: 'game-1', at }, 'admin')
    expect(JSON.stringify(world.ledger())).toBe(ledger)
    expect(JSON.stringify(world.db.rows('polls'))).toBe(polls)
    expect(JSON.stringify(world.db.get('sessions', ids.live))).toBe(session)
    expect(world.db.get('matches', 'game-1')).toMatchObject({ status: 'finished', endedAt: at })
  })

  it('refuses an end sent after the game was thrown away, which stays thrown away', () => {
    const world = harness()
    world.ok('startSessionMatch', start('game-1'), 'admin')
    world.ok('discardMatch', { matchId: 'game-1' }, 'admin')
    world.refused('finishMatch', { matchId: 'game-1', at }, 'admin', 'conflict')
    expect(world.db.get('matches', 'game-1')?.status).toBe('discarded')
  })

  it('lets only who may operate the board start or end a game', () => {
    const world = harness()
    world.refused('startSessionMatch', start('game-1'), 'member', 'forbidden')
    world.ok('startSessionMatch', start('game-1'), 'admin')
    world.refused('finishMatch', { matchId: 'game-1', at }, 'member', 'forbidden')
  })
})
