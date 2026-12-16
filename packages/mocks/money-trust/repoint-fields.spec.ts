import { Player } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { repointGroup } from '@repo/rules/repoint'
import { harness, ids, people, type Harness } from './fixture'

/*
 * The "who did this" fields a join of two Players touches, as their writers
 * fill them (the repointGroup audit): a group's Player moves with the join,
 * a Person never does. otherAdmin joins the group by invitation, so their
 * Player there has an id of its own, unlike the fixture's people, whose
 * Player shares their Person's id.
 */

/** otherAdmin in the group with a Player of their own; answers its id. */
function ownPlayer(world: Harness, role: 'member' | 'admin' = 'member'): string {
  world.ok(
    'inviteToGroup',
    {
      invitationId: 'inv-own',
      groupId: ids.group,
      personId: people.otherAdmin,
      membershipId: 'm-own',
      role,
      code: world.newCode('otherAdmin'),
    },
    'admin',
  )
  world.ok('answerGroupInvitation', { invitationId: 'inv-own', accept: true }, 'otherAdmin')
  const own = world.db
    .rows('players')
    .find((row) => row.groupId === ids.group && row.personId === people.otherAdmin)
  if (own === undefined) throw new Error('The invitation gives them a Player of the group')
  expect(own.id).not.toBe(people.otherAdmin)
  return own.id
}

describe('who did this, through a join of two Players', () => {
  it("records a venue's booking as cancelled by the Person, never a group's Player", () => {
    const world = harness({ open: { bookings: true } })
    const own = ownPlayer(world, 'admin')
    world.ok(
      'requestBooking',
      {
        venueId: ids.venue,
        courtId: 'court-1',
        groupId: ids.group,
        purpose: { kind: 'session', sessionId: ids.ahead },
        spans: [
          {
            bookingId: 'pelada',
            startsAt: '2026-12-17T22:00:00.000Z',
            endsAt: '2026-12-17T23:00:00.000Z',
          },
        ],
      },
      'admin',
    )
    world.ok('deleteSession', { sessionId: ids.ahead }, 'otherAdmin')
    const booking = world.db.get('bookings', 'pelada')
    expect(booking).toMatchObject({ status: 'cancelled', decidedBy: people.otherAdmin })
    expect(booking?.decidedBy).not.toBe(own)
  })

  /*
   * A Person's id is never the Player a join takes away today (a link keeps
   * the Player that shares the Person's id; an organizer joins only unlinked
   * Players), so only a map that names one shows it.
   */
  it('never moves the Person a Player holds aside while an erasure waits', () => {
    const world = harness()
    const record = world.db.get('players', people.dropIn)
    if (record === undefined) throw new Error('The fixture has the drop-in player')
    world.db.put('players', Player.parse({ ...record, id: 'p-held', erasureHold: people.member }))
    world.db.commit()
    repointGroup(world.db, ids.group, new Map([[people.member, people.monthly]]))
    world.db.commit()
    expect(world.db.get('players', 'p-held')).toMatchObject({ erasureHold: people.member })
  })
})
