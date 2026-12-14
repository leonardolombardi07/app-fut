import { PlayerId, presetFor, teamChanges, tooOldToSend, type StageNames } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { harness, ids, people, type Harness } from './fixture'

/*
 * A championship's result is what people argue about: the table counts only
 * games that were played. A game is finished only after it started, a line of
 * play goes only on a game that started, and starting a game that is over is
 * refused, so a stale screen or an agent learns the truth instead of a quiet
 * nothing. Starting a game that is live already stays quiet: two organizers
 * may tap at once.
 */

const stageNames: StageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata-mata',
  playoff: 'Play-off',
  final: 'Final',
  swiss: 'Suico',
  doubleElimination: 'Dupla',
}
const cup = 'cup-results'
const at = '2026-06-02T12:00:00.000Z'

/** A league of four, with people on every team so its games may start, and one of its games. */
function league(): { world: Harness; game: { id: string; homeTeamId: string } } {
  const world = harness()
  const fit = presetFor('league', 4, stageNames)
  if (!fit.fits) throw new Error('A league of four does not fit')
  world.ok(
    'createCompetition',
    {
      competitionId: cup,
      name: 'Copa',
      format: 'society',
      groupId: ids.group,
      startsAt: '2026-06-01T09:00',
      endsAt: '2026-06-30T18:00',
      stages: fit.stages,
      teams: ['a', 'b', 'c', 'd'].map((letter) => ({ teamId: `${cup}-${letter}`, name: letter })),
    },
    'admin',
  )
  const created = world.db.get('competitions', cup)
  if (created === undefined) throw new Error('The championship was not created')
  const squads = [
    [people.member, people.monthly],
    [people.hired, people.dropIn],
    [people.guest, people.teen],
    [people.admin],
  ]
  const filled = created.teams.map((team, index) => {
    const squad = (squads[index] ?? []).map((id) => PlayerId.parse(id))
    const slots = team.lineup.slots.map((slot, place) => squad[place] ?? slot)
    return { ...team, lineup: { ...team.lineup, slots } }
  })
  world.ok(
    'changeCompetitionTeams',
    { competitionId: cup, changes: teamChanges(created.teams, filled) },
    'admin',
  )
  const game = world.db
    .rows('matches')
    .find((row) => row.context.kind === 'competition' && row.context.competitionId === cup)
  if (game === undefined) throw new Error('The league has no game')
  return { world, game: { id: game.id, homeTeamId: game.homeTeamId } }
}

/** How many games the table counts, over every team. */
function playedInTable(world: Harness): number {
  const answer = world.query('championship', { competition: cup }, 'admin')
  if (answer.status !== 200 || !('body' in answer)) throw new Error('No championship answer')
  const body: unknown = answer.body
  const rows = JSON.stringify(body).match(/"played":(\d+)/g) ?? []
  return rows.reduce((sum, row) => sum + Number(row.slice('"played":'.length)), 0)
}

function goal(game: { id: string; homeTeamId: string }, eventId: string) {
  return { eventId, matchId: game.id, at, seq: 0, teamId: game.homeTeamId }
}

describe('a championship result', () => {
  it('refuses to finish a game that never started, so the table counts no game nobody played', () => {
    const { world, game } = league()
    world.refused('finishMatch', { matchId: game.id, at }, 'admin', 'conflict')
    expect(world.db.get('matches', game.id)?.status).toBe('scheduled')
    expect(playedInTable(world)).toBe(0)
  })

  it('refuses a goal on a game that has not started, which would greet its kick-off as a score', () => {
    const { world, game } = league()
    world.refused('recordGoal', goal(game, 'e-early'), 'admin', 'conflict')
    world.refused(
      'recordCard',
      { ...goal(game, 'e-card'), playerId: people.member, card: 'yellow' },
      'admin',
      'conflict',
    )
  })

  it('counts a game started, scored and finished, and refuses to start it again once over', () => {
    const { world, game } = league()
    world.ok('startMatch', { matchId: game.id, at }, 'admin')
    world.ok('recordGoal', goal(game, 'e-1'), 'admin')
    world.ok('finishMatch', { matchId: game.id, at }, 'admin')
    expect(playedInTable(world)).toBe(2)
    world.refused('startMatch', { matchId: game.id, at }, 'admin', 'conflict')
    expect(world.db.get('matches', game.id)?.status).toBe('finished')
    /* Finishing it again changes nothing and says nothing: the result stands. */
    const before = world.snapshot()
    world.ok('finishMatch', { matchId: game.id, at }, 'admin')
    expect(world.snapshot()).toBe(before)
  })

  it('counts a goal once when a device sends it again after its outbox stopped (30 days)', () => {
    /*
     * The outbox stops sending a tap a month old; the person may send it
     * again, as a new command with the same input. Had the first try landed
     * with its answer lost, the goal must not count twice: its old id is
     * remembered for ever, and its event id is taken.
     */
    const { world, game } = league()
    world.ok('startMatch', { matchId: game.id, at }, 'admin')
    const madeAt = world.now().getTime()
    world.ok('recordGoal', goal(game, 'e-kept'), 'admin', 'goal-from-the-device')
    const scored = world.snapshot()
    world.at('2027-01-11T23:30:00.000Z')
    expect(tooOldToSend(madeAt, world.now().getTime())).toBe(true)
    world.ok('recordGoal', goal(game, 'e-kept'), 'admin', 'goal-from-the-device')
    expect(world.snapshot()).toBe(scored)
    world.refused('recordGoal', goal(game, 'e-kept'), 'admin', 'conflict')
  })

  it('stays quiet when two organizers start the same game, and when a start is sent again', () => {
    const { world, game } = league()
    world.ok('startMatch', { matchId: game.id, at }, 'admin', 'start-once')
    const started = world.db.get('matches', game.id)
    world.ok('startMatch', { matchId: game.id, at: '2026-06-02T12:01:00.000Z' }, 'admin')
    world.ok('startMatch', { matchId: game.id, at }, 'admin', 'start-once')
    expect(world.db.get('matches', game.id)).toEqual(started)
  })
})
