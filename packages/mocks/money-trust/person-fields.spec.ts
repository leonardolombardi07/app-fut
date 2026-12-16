import {
  applicationRowsOf,
  erasureCommandId,
  ErasureId,
  Instant,
  MediaFile,
  OpenCall,
  placementOf,
  resourceNames,
  rowAsRead,
  type Row,
  type SubjectLookup,
  StoredAvailability,
  withApplications,
  withoutApplications,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { scopeOfRow } from '@repo/rules/row-scope'
import { applicantsToPeople, heldCallById } from '@repo/rules/call-applications'
import { availabilitiesToPeople } from '@repo/rules/availability-people'
import { harness, ids, people, type Harness } from './fixture'

/*
 * The fields that hold a Person are named for one (C30.15). A call is
 * answered by a person: an invitation names their Person, and one sent by an
 * older build as a Player is stored as that Player's Person. The old input
 * names are still accepted for 30 days; sent beside the new one they must
 * agree. The row upgrade that maps stored applicants spares erased people and
 * guests with nobody behind them, and stops before it writes on an id that
 * names nobody and on two applicants who would become one Person. Repointing
 * a group's Players never moves who put a picture up: that is a Person.
 */

const callId = 'call-people'

/** The member's Player in the other group: a second id of the same Person. */
function elsewhere(world: Harness): string {
  const player = world.db
    .rows('players')
    .find((row) => row.personId === people.member && row.groupId === ids.otherGroup)
  if (player === undefined) throw new Error('The member plays in the other group too')
  return player.id
}

/** A call for one outfield player on the day ahead, the member free to be asked. */
function withCall(): Harness {
  const world = harness({ shared: true })
  world.at('2026-12-09T12:00:00.000Z')
  world.ok(
    'openCall',
    {
      kind: 'session',
      callId,
      groupId: ids.group,
      sessionId: ids.ahead,
      role: 'outfield',
      spots: 2,
      policy: { kind: 'open' },
    },
    'admin',
  )
  world.ok(
    'postAvailability',
    {
      availabilityId: 'free',
      role: 'outfield',
      weekdays: [4],
      periods: ['evening'],
      area: 'Tijuca',
    },
    'member',
  )
  return world
}

function applicants(world: Harness): { playerId: string; status: string }[] {
  return (heldCallById(world.db, callId)?.applications ?? []).map((row) => ({
    playerId: row.playerId,
    status: row.status,
  }))
}

/** Every table, as text. */
function everything(world: Harness): string {
  return JSON.stringify(resourceNames.map((name) => [name, world.db.rows(name)]))
}

describe('inputs named for a Person', () => {
  it('invites a Person by personId, and stores the Person an older build names by a Player of theirs', () => {
    const now = withCall()
    now.ok('inviteToCall', { callId, personId: people.member }, 'admin')
    const before = withCall()
    before.ok('inviteToCall', { callId, playerId: elsewhere(before) }, 'admin')
    expect(applicants(now)).toEqual([{ playerId: people.member, status: 'invited' }])
    expect(everything(before)).toBe(everything(now))
  })

  it('does not invite a Person twice when asked once by each of their ids', () => {
    const world = withCall()
    world.ok('inviteToCall', { callId, personId: people.member }, 'admin')
    world.ok('inviteToCall', { callId, playerId: elsewhere(world) }, 'admin')
    expect(applicants(world)).toEqual([{ playerId: people.member, status: 'invited' }])
  })

  it('refuses both names when they differ, writing nothing, and takes both when alike', () => {
    const world = withCall()
    world.refused(
      'inviteToCall',
      { callId, personId: people.member, playerId: people.outsider },
      'admin',
      'invalid',
    )
    world.ok('inviteToCall', { callId, personId: people.member, playerId: people.member }, 'admin')
    expect(applicants(world)).toEqual([{ playerId: people.member, status: 'invited' }])
  })

  it('refuses a Player sent as personId, writing nothing: only the old name takes a Player', () => {
    const world = withCall()
    world.refused('inviteToCall', { callId, personId: elsewhere(world) }, 'admin', 'notFound')
  })

  it('refuses an invitation that names nobody under either name', () => {
    withCall().refused('inviteToCall', { callId }, 'admin', 'invalid')
  })

  it('withdraws the same invitation by applicantId, or by a Player of the Person under the old name', () => {
    const now = withCall()
    now.ok('inviteToCall', { callId, personId: people.member }, 'admin')
    now.ok('withdrawApplication', { callId, applicantId: people.member }, 'admin')
    const before = withCall()
    before.ok('inviteToCall', { callId, personId: people.member }, 'admin')
    before.ok('withdrawApplication', { callId, playerId: elsewhere(before) }, 'admin')
    expect(applicants(now)).toEqual([{ playerId: people.member, status: 'withdrawn' }])
    expect(everything(before)).toBe(everything(now))
  })

  it('decides a request by applicantId as by the old name', () => {
    const [now, before] = (['applicantId', 'playerId'] as const).map((name) => {
      const world = withCall()
      world.ok('applyToCall', { callId }, 'outsider')
      world.ok(
        'decideApplication',
        {
          callId,
          [name]: people.outsider,
          decision: 'accepted',
          attendanceId: 'a-outsider',
          membershipId: 'm-outsider',
          teamId: 't-outsider',
        },
        'admin',
      )
      return world
    })
    if (now === undefined || before === undefined) throw new Error('Both worlds')
    expect(applicants(now)).toEqual([{ playerId: people.outsider, status: 'accepted' }])
    expect(everything(before)).toBe(everything(now))
  })

  it('names a member by playerId as by the old membershipId, writing the same rows', () => {
    const [now, before] = (['playerId', 'membershipId'] as const).map((name) => {
      const world = harness()
      const member = name === 'playerId' ? people.member : `m-${people.member}-${ids.group}`
      world.ok(
        'setAttributes',
        { [name]: member, changeId: 'change-1', attributes: { overall: 80 } },
        'admin',
      )
      world.ok('setPlaystyles', { [name]: member, playstyles: [] }, 'admin')
      world.ok(
        'saveAttributes',
        {
          groupId: ids.group,
          batchId: 'batch-1',
          entries: [{ [name]: member, changeId: 'change-2', attributes: { overall: 70 } }],
        },
        'admin',
      )
      world.ok('removeMember', { [name]: member }, 'admin')
      world.ok('restoreMember', { [name]: member }, 'admin')
      return world
    })
    if (now === undefined || before === undefined) throw new Error('Both worlds')
    expect(everything(before)).toBe(everything(now))
  })
})

describe('the row upgrade that makes applicants People', () => {
  /** A call storing these applicants as an older build left them, in an array or as rows. */
  function stored(world: Harness, list: readonly string[], mode: 'array' | 'rows'): void {
    const call = world.db.get('openCalls', callId)
    if (call === undefined) throw new Error('The call is there')
    const applications = list.map((playerId, index) => ({
      playerId,
      status: 'pending',
      at: `2026-12-09T12:0${String(index)}:00.000Z`,
    }))
    const held = withApplications(OpenCall.parse({ ...call, applications }), [])
    if (mode === 'rows') {
      world.db.put('openCalls', withoutApplications(held))
      for (const row of applicationRowsOf(held)) world.db.put('callApplications', row)
    } else {
      world.db.put('openCalls', held)
    }
    world.db.commit()
  }

  /** Who the API's log says was erased: the outsider, after `erased`. */
  const gone: ReadonlySet<string> = new Set([people.outsider])

  /** The outsider, erased: their Person is gone, and having no Player, no line of links names them. */
  function erased(world: Harness): void {
    world.ok('requestErasure', { erasureId: 'erasure-o', groupIds: [ids.group] }, 'outsider')
    world.ok(
      'erasePerson',
      { erasureId: 'erasure-o', groupIds: [ids.group], photoIds: [], early: true },
      'outsider',
      erasureCommandId(ErasureId.parse('erasure-o')),
    )
  }

  for (const mode of ['array', 'rows'] as const) {
    it(`maps a Player with someone behind it and keeps a Person, a guest and an erased id (${mode})`, () => {
      const world = withCall()
      erased(world)
      stored(world, [elsewhere(world), people.admin, people.guest, people.outsider], mode)
      applicantsToPeople(world.db, gone)
      world.db.commit()
      expect(
        applicants(world)
          .map((row) => row.playerId)
          .sort(),
      ).toEqual([people.member, people.admin, people.guest, people.outsider].sort())
      if (mode === 'rows') {
        expect(world.db.get('openCalls', callId)?.applications).toBeUndefined()
        expect(
          world.db
            .rows('callApplications')
            .map((row) => row.applicantId)
            .sort(),
        ).toEqual([people.member, people.admin, people.guest, people.outsider].sort())
      }
      const once = everything(world)
      applicantsToPeople(world.db, gone)
      world.db.commit()
      expect(everything(world)).toBe(once)
    })

    it(`stops on an id that names nobody, writing nothing (${mode})`, () => {
      const world = withCall()
      stored(world, [elsewhere(world), 'p-nobody'], mode)
      const before = everything(world)
      expect(() => applicantsToPeople(world.db, gone)).toThrow(`${callId} p-nobody`)
      expect(everything(world)).toBe(before)
    })

    it(`stops on two applicants who are one Person, writing nothing (${mode})`, () => {
      const world = withCall()
      stored(world, [people.member, elsewhere(world)], mode)
      const before = everything(world)
      expect(() => applicantsToPeople(world.db, gone)).toThrow('one Person')
      expect(everything(world)).toBe(before)
    })
  }
})

describe('a post stored under personId (row shape 18)', () => {
  const post = {
    id: 'free',
    personId: people.member,
    role: 'outfield',
    weekdays: [4],
    periods: ['evening'],
    area: 'Tijuca',
    postedAt: '2026-12-09T12:00:00.000Z',
    until: '2026-12-23T12:00:00.000Z',
    status: 'open',
  }

  it('reads a post stored before under the new name, unparsed or parsed (the write release)', () => {
    const { personId, ...rest } = post
    const old = { ...rest, playerId: personId }
    expect(rowAsRead('availabilities', old)).toMatchObject({ personId: people.member })
    expect(rowAsRead('availabilities', old)).not.toHaveProperty('playerId')
    expect(StoredAvailability.parse(old).personId).toBe(people.member)
    /* Any other row, and a post under the new name, is left as it is. */
    expect(rowAsRead('availabilities', post)).toBe(post)
    expect(rowAsRead('players', old)).toBe(old)
  })

  it("is its Person's scope, as under the old name", () => {
    function lookup(): undefined {
      return undefined
    }
    expect(scopeOfRow('availabilities', post, lookup)).toBe(`p:${people.member}`)
    const { personId, ...rest } = post
    expect(scopeOfRow('availabilities', { ...rest, playerId: personId }, lookup)).toBe(
      `p:${people.member}`,
    )
  })
})

describe('the availabilities write release (row shape 18)', () => {
  const at = Instant.parse('2026-12-09T12:00:00.000Z')
  const nobody: ReadonlySet<string> = new Set()

  function post(id: string, owner: string, status: 'open' | 'withdrawn' = 'open') {
    /* As a build before stored it, under the old name, parsed as the store reads it. */
    return StoredAvailability.parse({
      id,
      playerId: owner,
      role: 'outfield',
      weekdays: [4],
      periods: ['evening'],
      area: 'Tijuca',
      postedAt: at,
      until: '2026-12-23T12:00:00.000Z',
      status,
    })
  }

  it("stores a new post under personId, and a person's new post replaces one stored before", () => {
    const world = harness({ shared: true })
    world.at(at)
    world.db.put('availabilities', post('old', people.member))
    world.db.commit()
    world.ok(
      'postAvailability',
      {
        availabilityId: 'new',
        role: 'either',
        weekdays: [2],
        periods: ['morning'],
        area: 'Centro',
      },
      'member',
    )
    expect(world.db.get('availabilities', 'new')).toMatchObject({ personId: people.member })
    expect(world.db.get('availabilities', 'new')).not.toHaveProperty('playerId')
    expect(world.db.get('availabilities', 'old')).toMatchObject({ status: 'withdrawn' })
    world.ok('withdrawAvailability', { availabilityId: 'new' }, 'member')
    expect(world.db.get('availabilities', 'new')).toMatchObject({ status: 'withdrawn' })
  })

  it('names the Person behind a Player, keeps a Person, and writes nothing on a second run', () => {
    const world = harness({ shared: true })
    world.at(at)
    world.db.put('availabilities', post('by-player', elsewhere(world)))
    world.db.put('availabilities', post('by-person', people.outsider))
    world.db.put('availabilities', post('lapsed', people.outsider, 'withdrawn'))
    world.db.commit()
    expect(availabilitiesToPeople(world.db, nobody, at)).toEqual(['availabilities'])
    world.db.commit()
    expect(world.db.get('availabilities', 'by-player')?.personId).toBe(people.member)
    expect(world.db.get('availabilities', 'by-person')?.personId).toBe(people.outsider)
    expect(world.db.get('availabilities', 'lapsed')?.personId).toBe(people.outsider)
    const after = everything(world)
    availabilitiesToPeople(world.db, nobody, at)
    world.db.commit()
    expect(everything(world)).toBe(after)
  })

  it('stops on an id that names nobody, and on two open posts of one Person, writing nothing', () => {
    const world = harness({ shared: true })
    world.at(at)
    world.db.put('availabilities', post('nobody', 'p-nobody'))
    world.db.commit()
    const before = everything(world)
    expect(() => availabilitiesToPeople(world.db, nobody, at)).toThrow('neither a Person')
    expect(everything(world)).toBe(before)

    const two = harness({ shared: true })
    two.at(at)
    two.db.put('availabilities', post('here', people.member))
    two.db.put('availabilities', post('there', elsewhere(two)))
    two.db.commit()
    const was = everything(two)
    expect(() => availabilitiesToPeople(two.db, nobody, at)).toThrow('one Person')
    expect(everything(two)).toBe(was)
  })
})

describe('a post stored under personId, by subject', () => {
  it("is placed in its Person's own subject when it comes unparsed", () => {
    const lookup: SubjectLookup = {
      get: () => undefined,
      playersOfPerson: () => [],
      applicationsOfCall: () => [],
    }
    /* As a store row arrives, without its parse: the type names the old field only. */
    const stored = z.custom<Row<'availabilities'>>().parse({
      id: 'free',
      personId: people.member,
      role: 'outfield',
      weekdays: [4],
      periods: ['evening'],
      area: 'Tijuca',
      postedAt: '2026-12-09T12:00:00.000Z',
      until: '2026-12-23T12:00:00.000Z',
      status: 'open',
    })
    expect(placementOf('availabilities', stored, lookup).in).toEqual([`me:${people.member}`])
  })
})

describe('repointing a group', () => {
  /*
   * Who put a picture up is the group's Player that acted (`addMedia` stores
   * `allow`'s answer), so a join moves it. Kept still, a person whose own
   * Player is joined away by taking one offered could no longer edit or take
   * down their own picture.
   */
  it('moves who put a picture up with a join, so they still edit it', () => {
    const world = harness()
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-own',
        groupId: ids.group,
        personId: people.otherAdmin,
        membershipId: 'm-own',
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
    world.db.put(
      'mediaFiles',
      MediaFile.parse({
        id: 'file-1',
        owner: { kind: 'group', groupId: ids.group },
        contentType: 'image/jpeg',
        size: 100,
        uploadedBy: own.id,
        at: '2026-12-09T12:00:00.000Z',
      }),
    )
    world.db.commit()
    world.ok(
      'addMedia',
      {
        mediaId: 'media-1',
        context: { kind: 'session', sessionId: ids.ahead },
        source: { kind: 'image', fileId: 'file-1', width: 100, height: 100 },
        players: [],
      },
      'otherAdmin',
    )
    expect(world.db.get('media', 'media-1')).toMatchObject({ addedBy: own.id })

    /* Offered the group's record of them: taking it joins their own Player away. */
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
        firstName: 'Novo',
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
        personId: people.otherAdmin,
        membershipId: 'm-inv-record',
        linkPlayerId: 'p-record',
      },
      'admin',
    )
    world.ok('answerGroupInvitation', { invitationId: 'inv-record', accept: true }, 'otherAdmin')
    expect(world.db.get('players', own.id)).toBeUndefined()
    expect(world.db.get('media', 'media-1')).toMatchObject({ addedBy: 'p-record' })
    world.ok('editMedia', { mediaId: 'media-1', title: 'Golaço' }, 'otherAdmin')
    expect(world.db.get('media', 'media-1')).toMatchObject({ title: 'Golaço' })
  })
})
