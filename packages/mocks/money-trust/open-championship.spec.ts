import { CompetitionId, isPublished, presetFor, type StageNames } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { membershipsOf } from '@repo/rules/standing'
import { harness, ids, people, type Harness, type Person } from './fixture'

/*
 * An open championship can be operated (C27.2). Every championship belongs
 * to a group (docs/design/person-player.md, section 10, decision 5): one of
 * no group the creator had gets a group made for it, with the creator as its
 * organizer, and is published from the start by its address. Who may then
 * operate it, who may not, and that rows from before (of no group) are still
 * operated by nobody.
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

function openCup(extra: object = {}): object {
  const fit = presetFor('knockout', 4, stageNames)
  if (!fit.fits) throw new Error('A knockout of four does not fit')
  return {
    competitionId: 'cup-open',
    name: 'Copa do Aterro',
    format: 'society',
    newGroup: { groupId: 'group-aterro', membershipId: 'm-aterro' },
    address: 'copa-do-aterro',
    startsAt: '2026-06-01T09:00',
    endsAt: '2026-06-30T18:00',
    stages: fit.stages,
    teams: [
      { teamId: 'aterro-a', name: 'Um' },
      { teamId: 'aterro-b', name: 'Dois' },
      { teamId: 'aterro-c', name: 'Tres' },
      { teamId: 'aterro-d', name: 'Quatro' },
    ],
    ...extra,
  }
}

function firstGame(world: Harness, competitionId: string): string {
  const match = world.db
    .rows('matches')
    .find(
      (row) => row.context.kind === 'competition' && row.context.competitionId === competitionId,
    )
  if (match === undefined) throw new Error('No game was scheduled')
  return match.id
}

/* Outsider stands for Ana: signed in, in none of the fixture's groups. */
const ana: Person = 'outsider'

describe('an open championship', () => {
  it('makes a group for it, with its creator as the organizer, published by its address', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    const cup = world.db.get('competitions', 'cup-open')
    expect(cup?.groupId).toBe('group-aterro')
    expect(cup?.slug).toBe('copa-do-aterro')
    expect(cup === undefined ? false : isPublished(cup)).toBe(true)
    const group = world.db.get('groups', 'group-aterro')
    expect(group?.name).toBe('Copa do Aterro')
    /* No fee is charged until its organizer sets one. */
    expect(group?.dropInFee).toBe(0)
    expect(group?.monthlyFee).toBe(0)
    const founders = membershipsOf(world.db).filter((row) => row.groupId === 'group-aterro')
    expect(founders).toHaveLength(1)
    expect(founders[0]?.role).toBe('admin')
    expect(world.db.get('players', founders[0]?.playerId ?? '')?.personId).toBe(people[ana])
    expect(world.ledger().filter((row) => row.groupId === 'group-aterro')).toEqual([])
  })

  it('is operated by its creator: its games, its settings', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    const game = firstGame(world, 'cup-open')
    world.ok(
      'recordWalkover',
      {
        eventId: 'e-walkover',
        matchId: game,
        at: '2026-06-01T12:00:00.000Z',
        seq: 0,
        absent: 'away',
      },
      ana,
    )
    expect(world.db.rows('matchEvents').filter((row) => row.matchId === game)).toHaveLength(1)
    world.ok(
      'setCompetitionDescription',
      { competitionId: 'cup-open', description: 'No Aterro do Flamengo' },
      ana,
    )
  })

  it('is operated by nobody else, and a refusal writes nothing', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    const game = firstGame(world, 'cup-open')
    for (const who of ['admin', 'member', 'otherAdmin'] as const) {
      world.refused(
        'startMatch',
        { matchId: game, at: '2026-06-01T12:00:00.000Z' },
        who,
        'forbidden',
      )
      world.refused(
        'setCompetitionDescription',
        { competitionId: 'cup-open', description: 'Nossa' },
        who,
        'forbidden',
      )
    }
    world.refused(
      'startMatch',
      { matchId: game, at: '2026-06-01T12:00:00.000Z' },
      null,
      'unauthenticated',
    )
  })

  it('refuses a championship of no group, both a group and a new one, or no address', () => {
    const world = harness()
    world.refused('createCompetition', openCup({ newGroup: undefined }), ana, 'invalid')
    world.refused('createCompetition', openCup({ groupId: ids.group }), 'admin', 'invalid')
    world.refused('createCompetition', openCup({ address: undefined }), ana, 'invalid')
    world.refused('createCompetition', openCup(), null, 'unauthenticated')
  })

  it('refuses an address or a group id already taken', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    world.refused(
      'createCompetition',
      openCup({
        competitionId: 'cup-two',
        newGroup: { groupId: 'group-two', membershipId: 'm-two' },
      }),
      'member',
      'conflict',
    )
    world.refused(
      'createCompetition',
      openCup({
        competitionId: 'cup-two',
        address: 'copa-dois',
        newGroup: { groupId: ids.group, membershipId: 'm-two' },
      }),
      'member',
      'conflict',
    )
  })

  it('does it once when the same command is sent again', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana, 'command-open')
    const after = world.snapshot()
    world.ok('createCompetition', openCup(), ana, 'command-open')
    expect(world.snapshot()).toBe(after)
  })

  it('shows its public page to someone outside its group, signed out included', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    for (const who of ['member', null] as const) {
      expect(world.query('championship', { competition: 'copa-do-aterro' }, who)).toMatchObject({
        status: 200,
        body: { result: { competitionId: 'cup-open', name: 'Copa do Aterro' } },
      })
    }
  })

  it('leaves one of no group from before as it was: published, operated by nobody', () => {
    const world = harness()
    world.ok('createCompetition', openCup(), ana)
    const made = world.db.get('competitions', 'cup-open')
    if (made === undefined) throw new Error('Not created')
    const before = { ...made, id: CompetitionId.parse('cup-before') }
    delete before.groupId
    delete before.slug
    world.db.put('competitions', before)
    expect(isPublished(before)).toBe(true)
    for (const who of [ana, 'admin'] as const) {
      world.refused(
        'setCompetitionDescription',
        { competitionId: 'cup-before', description: 'Minha' },
        who,
        'forbidden',
      )
    }
  })
})
