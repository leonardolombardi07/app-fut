import { Instant, Photo } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { photoUploadersToPeople } from '@repo/rules'
import { harness, ids, people, type Harness } from './fixture'

/*
 * Who uploaded a photo is a Person (C30.17). Bruno (the outsider here) joins
 * the group as an organizer, so his Player there has an id of its own,
 * uploads a face for one of its Players, then takes the record Player Ana
 * offers him: his own Player is joined away. The photo must still be his, to
 * upload again and to erase.
 */

const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).buffer
const due = '2026-12-17T23:30:00.000Z'

/** Bruno in the group as an organizer, with a Player of his own; answers its id. */
function brunoJoins(world: Harness): string {
  world.ok(
    'inviteToGroup',
    {
      invitationId: 'inv-bruno',
      groupId: ids.group,
      personId: people.outsider,
      membershipId: 'm-bruno',
      role: 'admin',
      code: world.newCode('outsider'),
    },
    'admin',
  )
  world.ok('answerGroupInvitation', { invitationId: 'inv-bruno', accept: true }, 'outsider')
  const own = world.db
    .rows('players')
    .find((row) => row.groupId === ids.group && row.personId === people.outsider)
  if (own === undefined) throw new Error('The invitation gives him a Player of the group')
  expect(own.id).not.toBe(people.outsider)
  return own.id
}

/** Ana offers Bruno the group's record of him; taking it joins his own Player away. */
function brunoTakesTheRecord(world: Harness): void {
  world.ok(
    'createInvite',
    { inviteId: 'abcd1009', groupId: ids.group, requires: 'nothing' },
    'admin',
  )
  world.ok(
    'joinByInvite',
    {
      inviteId: 'abcd1009',
      playerId: 'p-record',
      membershipId: 'm-p-record',
      attendanceId: 'a-p-record',
      firstName: 'Bruno',
      goalkeeper: false,
      answer: 'in',
      sessionId: ids.ahead,
      phoneConfirmed: false,
    },
    null,
  )
  world.ok(
    'inviteToGroup',
    {
      invitationId: 'inv-record',
      groupId: ids.group,
      personId: people.outsider,
      membershipId: 'm-inv-record',
      linkPlayerId: 'p-record',
    },
    'admin',
  )
  world.ok('answerGroupInvitation', { invitationId: 'inv-record', accept: true }, 'outsider')
}

describe('who uploaded a photo, through a join', () => {
  it('stays the person, to upload again and to erase', async () => {
    const world = harness()
    const own = brunoJoins(world)
    const photo = { id: 'ph-bruno', playerId: people.guest, contentType: 'image/jpeg', bytes }
    expect(await world.backend.uploadPhoto(photo, people.outsider)).toEqual({ status: 204 })
    expect(world.db.get('photos', 'ph-bruno')).toMatchObject({ uploadedBy: people.outsider })

    brunoTakesTheRecord(world)
    expect(world.db.get('players', own)).toBeUndefined()
    expect(world.db.get('photos', 'ph-bruno')).toMatchObject({
      playerId: people.guest,
      uploadedBy: people.outsider,
    })
    /* The record kept its own role: Ana makes him an organizer again (a join keeps the kept Player's). */
    world.ok('updatePlayer', { playerId: 'p-record', role: 'admin' }, 'admin')
    /* The same upload again is the same photo, his. */
    expect(await world.backend.uploadPhoto(photo, people.outsider)).toEqual({ status: 204 })

    /* Nothing shows it: erasing him takes it with him. */
    world.ok('requestErasure', { erasureId: 'erasure-1', groupIds: [ids.group] }, 'outsider')
    world.at(due)
    world.ok(
      'erasePerson',
      {
        erasureId: 'erasure-1',
        groupIds: [ids.group],
        photoIds: [],
        unusedUploads: [{ kind: 'photo', id: 'ph-bruno', playerId: people.guest }],
      },
      'outsider',
    )
    expect(world.db.get('photos', 'ph-bruno')).toBeUndefined()
  })
})

describe('the row upgrade (20261218_photo_uploaders)', () => {
  const at = Instant.parse('2026-12-09T12:00:00.000Z')

  function stored(world: Harness, id: string, uploadedBy: string): void {
    world.db.put(
      'photos',
      Photo.parse({
        id,
        playerId: people.guest,
        contentType: 'image/jpeg',
        size: 8,
        uploadedBy,
        at,
      }),
    )
  }

  it('names the Person behind each uploader a build before stored, once', () => {
    const world = harness()
    const own = brunoJoins(world)
    /* As the release before stored them: by his Player in the group. */
    stored(world, 'ph-joined', own)
    stored(world, 'ph-person', people.admin)
    stored(world, 'ph-nobody', 'p-nobody')
    world.db.commit()
    brunoTakesTheRecord(world)
    /* A Player stored, still there and linked. */
    stored(world, 'ph-linked', 'p-record')
    world.db.commit()

    expect(photoUploadersToPeople(world.db)).toEqual(['photos'])
    world.db.commit()
    expect(world.db.get('photos', 'ph-linked')?.uploadedBy).toBe(people.outsider)
    /* Joined away: through the log of links to the Player kept, and its Person. */
    expect(world.db.get('photos', 'ph-joined')?.uploadedBy).toBe(people.outsider)
    expect(world.db.get('photos', 'ph-person')?.uploadedBy).toBe(people.admin)
    expect(world.db.get('photos', 'ph-nobody')?.uploadedBy).toBe('p-nobody')
    /* Whose photo it is never changes. */
    expect(world.db.get('photos', 'ph-joined')?.playerId).toBe(people.guest)

    expect(photoUploadersToPeople(world.db)).toEqual([])
  })
})
