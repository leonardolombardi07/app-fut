import {
  Attachment,
  balances,
  ErasureId,
  erasureCommandId,
  GroupInvitation,
  idErased,
  Instant,
  Media,
  MediaFile,
  OpenCall,
  Photo,
  PhotoId,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { listAsRead } from '../src/list-as-read'
import { readerOf } from '../src/standing'
import { appendsOnly, harness, ids, people, subjectEpoch, type Harness } from './fixture'

/*
 * Asking to be erased (C27.14, decision 65): the grace before day 8. Asking
 * hides the person at once and reversibly: each Player they hold keeps its
 * rows and its name in the group, its link to the Person put aside
 * (`erasureHold`), the Person's code with the request. Signing in within
 * seven days cancels it and every reader sees exactly what they saw before.
 * Asked and cancelled only by the person, on the account page; money never
 * moves.
 */

const group = ids.group
const other = ids.otherGroup
const memberThere = `${people.member}~${other}`

function ask(
  world: Harness,
  erasureId: string,
  groupIds: string[],
  as: 'member' | 'admin' = 'member',
) {
  world.ok('requestErasure', { erasureId, groupIds }, as)
}

/** What every one of these readers is told, as text: both groups' cores and their own. */
async function seenBy(world: Harness): Promise<Record<string, string>> {
  const readers = ['admin', 'member', 'monthly', 'guest', 'outsider', 'otherAdmin'] as const
  const seen: Record<string, string> = {}
  for (const reader of readers) {
    const answered = await world.backend.subjects(
      {
        epoch: subjectEpoch,
        subjects: [
          { key: `core:${group}` },
          { key: `core:${other}` },
          { key: `me:${people[reader]}` },
        ],
      },
      people[reader],
    )
    /* A version counts changes, so it moves on: what a reader is told is the rest. */
    seen[reader] = JSON.stringify(answered, (key, value: unknown) =>
      key === 'version' ? undefined : value,
    )
  }
  return seen
}

describe('asking to be erased: hidden at once, reversibly', () => {
  it('unlinks each Player they hold into a hold, keeps the rows, and moves no money', () => {
    const world = harness({ shared: true })
    const before = world.ledger().length
    const added = appendsOnly(world, () => {
      ask(world, 'erasure-1', [group, other])
    })
    expect(added).toEqual([])
    expect(world.ledger().length).toBe(before)
    const here = world.db.get('players', people.member)
    const there = world.db.get('players', memberThere)
    expect(here?.personId).toBeUndefined()
    expect(here?.erasureHold).toBe(people.member)
    expect(there?.personId).toBeUndefined()
    expect(there?.erasureHold).toBe(people.member)
    /* The name each group knows them by stays. */
    expect(here?.firstName).toBe('Bruno')
    const person = world.person('member')
    expect(person?.erasure).toMatchObject({
      id: 'erasure-1',
      askedAt: '2026-12-10T23:30:00.000Z',
      dueAt: '2026-12-17T23:30:00.000Z',
    })
  })

  it('leaves every balance where it was', () => {
    const world = harness({ shared: true })
    world.ok(
      'addCharge',
      { entryId: 'c-1', groupId: group, playerId: people.member, amount: 3000, reason: 'other' },
      'admin',
    )
    const owed = balances(world.ledger())
    ask(world, 'erasure-1', [group, other])
    expect(balances(world.ledger())).toEqual(owed)
  })

  it('is acknowledged when sent again, and a second request is refused', () => {
    const world = harness({ shared: true })
    ask(world, 'erasure-1', [group, other])
    const after = world.snapshot()
    ask(world, 'erasure-1', [group, other])
    expect(world.snapshot()).toBe(after)
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-2', groupIds: [group, other] },
      'member',
      'conflict',
    )
  })

  it('is refused to the only organizer of a group, writing nothing', () => {
    const world = harness()
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group] },
      'admin',
      'conflict',
    )
  })

  it('is refused unless every group they play in is named', () => {
    const world = harness({ shared: true })
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group] },
      'member',
      'invalid',
    )
  })

  it('lets the only organizer ask once their group is deleted, and cancel after', () => {
    const world = harness()
    world.ok('deleteGroup', { groupId: group }, 'admin')
    ask(world, 'erasure-1', [group], 'admin')
    expect(world.player('admin')?.erasureHold).toBe(people.admin)
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group] }, 'admin')
    expect(world.player('admin')?.personId).toBe(people.admin)
  })

  it('is refused signed out', () => {
    const world = harness()
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group] },
      null,
      'unauthenticated',
    )
  })
})

describe('while the request waits', () => {
  it('refuses to offer, merge or claim a held Player (a link needs an offer)', () => {
    const world = harness({ shared: true })
    ask(world, 'erasure-1', [group, other])
    world.refused(
      'inviteToGroup',
      {
        invitationId: 'inv-1',
        groupId: group,
        playerId: people.outsider,
        membershipId: 'm-inv-1',
        linkPlayerId: people.member,
      },
      'admin',
      'conflict',
    )
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.monthly, merge: people.member },
      'admin',
      'forbidden',
    )
    /* A claim (how a link-in guest gets an account) is the other way to take a Player: refused too. */
    world.refused('claimProfile', { playerId: people.member }, null, 'conflict')
  })
})

describe('their code', () => {
  it('finds nobody while the request waits, and comes back with a cancel', () => {
    const world = harness()
    world.ok('setPersonCode', { code: 'BRUN2345' }, 'member')
    /* Minted by the server (C27.16): the one they were given. */
    const code = world.person('member')?.code ?? ''
    expect(code).not.toBe('')
    /* The other group's organizer looks the member up by the code they were given. */
    function found() {
      const answer = world.query('findPeople', { groupId: other, text: code }, 'otherAdmin')
      return 'body' in answer && 'result' in answer.body ? JSON.stringify(answer.body.result) : ''
    }
    expect(found()).toContain(people.member)
    ask(world, 'erasure-1', [group])
    expect(world.person('member')?.code).toBeUndefined()
    expect(found()).not.toContain(people.member)
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group] }, 'member')
    expect(world.person('member')?.code).toBe(code)
    expect(found()).toContain(people.member)
  })

  it('stays with whoever took it meanwhile: the cancel gives none back', () => {
    const world = harness({ shared: true })
    world.ok('setPersonCode', { code: 'BRUN2345' }, 'member')
    const code = world.person('member')?.code
    if (code === undefined) throw new Error('no code minted')
    ask(world, 'erasure-1', [group, other])
    /*
     * A code is minted fresh, but a replay keeps the one it logged (C27.16):
     * the freed code can come back to someone else while the request waits.
     */
    const outsider = world.person('outsider')
    if (outsider === undefined) throw new Error('fixture')
    world.db.put('people', { ...outsider, code })
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group, other] }, 'member')
    expect(world.person('member')?.code).toBeUndefined()
    expect(world.person('outsider')?.code).toBe(code)
    expect(world.player('member')?.personId).toBe(people.member)
  })
})

describe('a code replayed from the log (C27.16 crossing)', () => {
  it('sets none while the request waits, and none for someone erased: nobody finds them by it', () => {
    const world = harness({ shared: true })
    world.ok('setPersonCode', { code: 'BRUN2345' }, 'member')
    const logged = world.idsTaken()
    ask(world, 'erasure-1', [group, other])
    const rows = world.snapshot()
    const held = world.replay('setPersonCode', { code: 'BRUN2345' }, 'member', logged)
    expect(held.response).toMatchObject({ status: 409 })
    expect(world.snapshot()).toBe(rows)
    world.ok(
      'erasePerson',
      { erasureId: 'erasure-1', groupIds: [group, other], photoIds: [], early: true },
      'member',
      erasureCommandId(ErasureId.parse('erasure-1')),
    )
    const after = world.snapshot()
    const gone = world.replay('setPersonCode', { code: 'BRUN2345' }, 'member', logged)
    expect(gone.response.status).not.toBe(204)
    expect(world.snapshot()).toBe(after)
    expect(world.person('member')).toBeUndefined()
  })
})

describe('signing in again cancels it', () => {
  it('works after a group they play in was deleted meanwhile', () => {
    const world = harness({ shared: true })
    ask(world, 'erasure-1', [group, other])
    world.ok('deleteGroup', { groupId: other }, 'otherAdmin')
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group, other] }, 'member')
    expect(world.db.get('players', memberThere)?.personId).toBe(people.member)
    expect(world.person('member')?.erasure).toBeUndefined()
  })

  it('gives every reader back exactly what they saw before', async () => {
    const world = harness({ shared: true, subjects: true })
    const before = await seenBy(world)
    const rows = world.snapshot()
    ask(world, 'erasure-1', [group, other])
    const during = await seenBy(world)
    expect(during).not.toEqual(before)
    for (const [reader, text] of Object.entries(during)) {
      /* Their own request is theirs to read; to anyone else each held Player reads as a guest's. */
      if (reader === 'member') continue
      expect(text, reader).not.toContain('erasure')
      expect(text, reader).not.toContain(`"personId":"${people.member}"`)
    }
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group, other] }, 'member')
    expect(await seenBy(world)).toEqual(before)
    expect(world.snapshot()).toBe(rows)
  })

  it('does nothing when no request waits, and refuses another request id', () => {
    const world = harness({ shared: true })
    const rows = world.snapshot()
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group, other] }, 'member')
    expect(world.snapshot()).toBe(rows)
    ask(world, 'erasure-1', [group, other])
    world.refused(
      'cancelErasure',
      { erasureId: 'erasure-9', groupIds: [group, other] },
      'member',
      'conflict',
    )
  })
})

/*
 * Day 8 (C27.14 P3): the irreversible part, run by the server as the person
 * once the grace has passed. Their Players stay in each group as the group
 * recorded them, with every row of history and money, unlinked for good; the
 * Person and what was theirs alone goes.
 */

const due = '2026-12-17T23:30:00.000Z'
const photoId = 'photo-member'

/** What the member has around the two groups, though a Player only in ours. */
function seedTheirs(world: Harness): void {
  world.ok(
    'addCharge',
    { entryId: 'c-1', groupId: group, playerId: people.member, amount: 3000, reason: 'other' },
    'admin',
  )
  world.ok(
    'postAvailability',
    {
      availabilityId: 'post-1',
      role: 'outfield',
      weekdays: [2],
      periods: ['evening'],
      area: 'Tijuca',
      note: 'Depois das 19h',
    },
    'member',
  )
  world.ok('vouchFor', { vouchId: 'vouch-1', groupId: group, playerId: people.guest }, 'member')
  const at = world.now().toISOString()
  world.db.put(
    'photos',
    Photo.parse({
      id: photoId,
      playerId: people.member,
      personId: people.member,
      contentType: 'image/jpeg',
      size: 100,
      uploadedBy: people.member,
      at,
    }),
  )
  const player = world.db.get('players', people.member)
  if (player !== undefined) world.db.put('players', { ...player, photo: PhotoId.parse(photoId) })
  world.db.put(
    'media',
    Media.parse({
      id: 'media-1',
      groupId: group,
      context: { kind: 'session', sessionId: ids.live },
      source: { kind: 'image', fileId: 'file-1', width: 10, height: 10 },
      players: [people.member, people.admin],
      addedBy: people.admin,
      addedAt: at,
    }),
  )
  /* In the other group, where they have no Player: an invitation and an application waiting. */
  world.db.put(
    'groupInvitations',
    GroupInvitation.parse({
      id: 'invitation-1',
      groupId: other,
      playerId: people.member,
      personId: people.member,
      membershipId: 'membership-new',
      role: 'member',
      invitedBy: people.otherAdmin,
      invitedAt: at,
      status: 'pending',
    }),
  )
  world.db.put(
    'openCalls',
    OpenCall.parse({
      id: 'call-1',
      groupId: other,
      policy: { kind: 'open' },
      status: 'open',
      openedAt: at,
      spots: 1,
      kind: 'session',
      sessionId: ids.otherLive,
      role: 'outfield',
      applications: [{ playerId: people.member, status: 'pending', at }],
    }),
  )
}

function erase(
  world: Harness,
  input: {
    erasureId?: string
    groupIds?: string[]
    photoIds?: string[]
    unusedUploads?: unknown[]
    early?: true
  } = {},
) {
  const erasureId = input.erasureId ?? 'erasure-1'
  world.ok(
    'erasePerson',
    {
      erasureId,
      groupIds: input.groupIds ?? [group, other],
      photoIds: input.photoIds ?? [photoId],
      ...(input.unusedUploads === undefined ? {} : { unusedUploads: input.unusedUploads }),
      ...(input.early === undefined ? {} : { early: input.early }),
    },
    'member',
    erasureCommandId(ErasureId.parse(erasureId)),
  )
}

describe('day 8: erasing for good', () => {
  it('ends each link for good and takes what was theirs; history and money stay', () => {
    const world = harness()
    seedTheirs(world)
    ask(world, 'erasure-1', [group, other])
    world.at(due)
    const owed = balances(world.ledger())
    const added = appendsOnly(world, () => {
      erase(world)
    })
    expect(added).toEqual([])
    expect(balances(world.ledger())).toEqual(owed)
    expect(world.person('member')).toBeUndefined()
    const player = world.db.get('players', people.member)
    /* The group's record of them stays: the name it knew them by, nobody behind it. */
    expect(player?.firstName).toBe('Bruno')
    expect(player?.personId).toBeUndefined()
    expect(player?.erasureHold).toBeUndefined()
    expect(player?.linkedAt).toBeUndefined()
    expect(player?.photo).toBeUndefined()
    const lines = world.db.rows('playerLinks').filter((line) => line.playerId === people.member)
    expect(lines.at(-1)).toMatchObject({ kind: 'unlinked', personId: people.member, erased: true })
    expect(world.db.get('photos', photoId)).toBeUndefined()
    expect(world.db.get('availabilities', 'post-1')).toBeUndefined()
    expect(world.db.get('vouches', 'vouch-1')).toBeUndefined()
    /* Withdrawn already by the request, and left so. */
    expect(world.db.get('groupInvitations', 'invitation-1')).toMatchObject({
      status: 'withdrawn',
    })
    expect(world.db.get('openCalls', 'call-1')?.applications).toEqual([
      expect.objectContaining({ playerId: people.member, status: 'withdrawn' }),
    ])
    expect(world.db.get('media', 'media-1')?.players).toEqual([people.admin])
    /* Their membership and every game stay the group's. */
    expect(player?.standing?.kind).toBe('member')
  })

  it('waits out the grace unless the operator erases early, and runs once', () => {
    const world = harness()
    seedTheirs(world)
    ask(world, 'erasure-1', [group, other])
    const input = { erasureId: 'erasure-1', groupIds: [group, other], photoIds: [photoId] }
    world.refused('erasePerson', input, 'member', 'conflict')
    erase(world, { early: true })
    const rows = world.snapshot()
    /* The job stopped after it and ran again: the same command id changes nothing. */
    erase(world, { early: true })
    expect(world.snapshot()).toBe(rows)
  })

  it('is refused with no request, another request, a group or a photo left out', () => {
    const world = harness()
    seedTheirs(world)
    const input = { erasureId: 'erasure-1', groupIds: [group, other], photoIds: [photoId] }
    world.refused('erasePerson', input, 'member', 'conflict')
    ask(world, 'erasure-1', [group, other])
    world.at(due)
    world.refused('erasePerson', { ...input, erasureId: 'erasure-9' }, 'member', 'conflict')
    world.refused('erasePerson', { ...input, groupIds: [other] }, 'member', 'invalid')
    world.refused('erasePerson', { ...input, photoIds: [] }, 'member', 'invalid')
    world.refused('erasePerson', input, 'admin', 'conflict')
    world.refused('erasePerson', input, null, 'unauthenticated')
  })

  it('finds a held Player in a group the cancel left out, as the erasure does', () => {
    const world = harness({ shared: true })
    ask(world, 'erasure-1', [group, other])
    world.refused(
      'cancelErasure',
      { erasureId: 'erasure-1', groupIds: [group] },
      'member',
      'invalid',
    )
  })

  it("takes what they uploaded that nothing uses; what a group uses stays the group's", () => {
    const world = harness()
    seedTheirs(world)
    const at = world.now().toISOString()
    /* A face for a player never added, and a receipt no entry took: theirs, shown nowhere. */
    world.db.put(
      'photos',
      Photo.parse({
        id: 'photo-never',
        playerId: 'p-never',
        contentType: 'image/jpeg',
        size: 100,
        uploadedBy: people.member,
        at,
      }),
    )
    world.db.put(
      'attachments',
      Attachment.parse({
        id: 'receipt-1',
        groupId: group,
        name: 'recibo.pdf',
        contentType: 'application/pdf',
        size: 100,
        uploadedBy: people.member,
        at,
      }),
    )
    /* The picture in the group's media is theirs too, and the group still shows it. */
    world.db.put(
      'mediaFiles',
      MediaFile.parse({
        id: 'file-1',
        owner: { kind: 'group', groupId: group },
        contentType: 'image/jpeg',
        size: 100,
        uploadedBy: people.member,
        at,
      }),
    )
    ask(world, 'erasure-1', [group, other])
    world.at(due)
    const unused = [
      { kind: 'photo', id: 'photo-never', playerId: 'p-never' },
      { kind: 'attachment', id: 'receipt-1', groupId: group },
    ]
    const input = { erasureId: 'erasure-1', groupIds: [group, other], photoIds: [photoId] }
    world.refused(
      'erasePerson',
      {
        ...input,
        unusedUploads: [
          ...unused,
          { kind: 'mediaFile', id: 'file-1', owner: { kind: 'group', groupId: group } },
        ],
      },
      'member',
      'conflict',
    )
    /* Named where it is not kept: refused, so the scope read is the one the row is in. */
    world.refused(
      'erasePerson',
      { ...input, unusedUploads: [{ kind: 'photo', id: photoId, playerId: 'p-never' }] },
      'member',
      'invalid',
    )
    /* Someone else's upload is never theirs to take, used or not. */
    world.db.put(
      'photos',
      Photo.parse({
        id: 'photo-admin',
        playerId: 'p-other',
        contentType: 'image/jpeg',
        size: 100,
        uploadedBy: people.admin,
        at,
      }),
    )
    world.refused(
      'erasePerson',
      { ...input, unusedUploads: [{ kind: 'photo', id: 'photo-admin', playerId: 'p-other' }] },
      'member',
      'invalid',
    )
    erase(world, { unusedUploads: unused })
    expect(world.db.get('photos', 'photo-admin')).toBeDefined()
    expect(world.db.get('photos', 'photo-never')).toBeUndefined()
    expect(world.db.get('attachments', 'receipt-1')).toBeUndefined()
    expect(world.db.get('mediaFiles', 'file-1')).toBeDefined()
  })

  it('never gives the id of an erased person to someone claiming their old profile', () => {
    const world = harness()
    seedTheirs(world)
    ask(world, 'erasure-1', [group, other])
    /* Held, not erased: the id is still theirs, and a cancel gives it back. */
    expect(idErased(world.db.rows('playerLinks'), people.member)).toBe(false)
    world.at(due)
    erase(world)
    /*
     * The member's Player shares their id (a profile from before Person and
     * Player). The API refuses a claim link for it, made or used, by the same
     * rule (`idErased`), before it binds an account to that id.
     */
    expect(idErased(world.db.rows('playerLinks'), people.member)).toBe(true)
    world.refused('claimProfile', { playerId: people.member }, null, 'conflict')
    expect(world.db.get('people', people.member)).toBeUndefined()
  })
})

/** A guest the group added by hand, with all a group may know of someone and a face. */
function addZe(world: Harness, playerId = 'p-ze', photo = 'photo-ze'): void {
  world.db.put(
    'photos',
    Photo.parse({
      id: photo,
      playerId,
      contentType: 'image/jpeg',
      size: 100,
      uploadedBy: people.admin,
      at: world.now().toISOString(),
    }),
  )
  world.ok(
    'addPlayers',
    {
      groupId: group,
      players: [
        {
          playerId,
          membershipId: `m-${playerId}`,
          firstName: 'José',
          lastName: 'Silva',
          nickname: 'Seu Zé',
          role: 'guest',
          position: 'centreBack',
          birthDate: '1950-01-02',
          club: 'Juventus da Mooca',
          heightCm: 170,
          photo,
        },
      ],
    },
    'admin',
  )
}

describe('forgetting a guest (decision D)', () => {
  it('leaves "Jogador N" and nothing of who they were; games, money and opinions stay', () => {
    const world = harness()
    addZe(world)
    world.ok(
      'addCharge',
      { entryId: 'c-ze', groupId: group, playerId: 'p-ze', amount: 2500, reason: 'other' },
      'admin',
    )
    const owed = balances(world.ledger())
    const added = appendsOnly(world, () => {
      world.ok('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin')
    })
    expect(added).toEqual([])
    /* A debt stays where it was, on the label: nobody can tell who owed it. */
    expect(balances(world.ledger())).toEqual(owed)
    const player = world.db.get('players', 'p-ze')
    expect(player).toMatchObject({ firstName: 'Jogador 1', forgotten: 1, position: 'centreBack' })
    for (const gone of [
      'lastName',
      'nickname',
      'birthDate',
      'club',
      'heightCm',
      'photo',
      'contact',
    ]) {
      expect(player, gone).not.toHaveProperty(gone)
    }
    expect(player?.standing?.kind).toBe('member')
    expect(world.db.get('photos', 'photo-ze')).toBeUndefined()
  })

  it('numbers each forgotten Player of a group once, for good', () => {
    const world = harness()
    addZe(world)
    addZe(world, 'p-ana', 'photo-ana')
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin')
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-ana' }, 'admin')
    expect(world.db.get('players', 'p-ze')?.firstName).toBe('Jogador 1')
    expect(world.db.get('players', 'p-ana')?.firstName).toBe('Jogador 2')
  })

  it("is the organizers' alone, never on a Player a person holds, and once", () => {
    const world = harness()
    addZe(world)
    world.refused('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'member', 'forbidden')
    world.refused('forgetPlayer', { groupId: group, playerId: 'p-ze' }, null, 'unauthenticated')
    world.refused('forgetPlayer', { groupId: group, playerId: people.member }, 'admin', 'conflict')
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin', 'forget-ze')
    const rows = world.snapshot()
    /* The same command id again is acknowledged and changes nothing; a new one is refused. */
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin', 'forget-ze')
    expect(world.snapshot()).toBe(rows)
    world.refused('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin', 'conflict')
  })

  it('is refused, writing nothing, while erasures are not open: its finish runs with them', () => {
    const world = harness({ open: { erasures: false } })
    addZe(world)
    const rows = world.snapshot()
    world.refused('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin', 'unavailable')
    expect(world.snapshot()).toBe(rows)
  })

  it('takes the names of the Players joined into it, and never gives a number twice', () => {
    const world = harness()
    addZe(world)
    addZe(world, 'p-ana', 'photo-ana')
    addZe(world, 'p-bia', 'photo-bia')
    /* Joined, then forgotten: the line that kept the old name says the label. */
    world.ok('mergePlayers', { groupId: group, keep: 'p-ze', merge: 'p-ana' }, 'admin')
    /* Forgotten, then joined away: its number stays given. */
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-bia' }, 'admin')
    world.ok('mergePlayers', { groupId: group, keep: 'p-ze', merge: 'p-bia' }, 'admin')
    world.ok('forgetPlayer', { groupId: group, playerId: 'p-ze' }, 'admin')
    expect(world.db.get('players', 'p-ze')?.firstName).toBe('Jogador 2')
    const joined = world.db
      .rows('playerLinks')
      .filter((line) => line.kind === 'joined' && line.playerId === 'p-ze')
    expect(joined.map((line) => (line.kind === 'joined' ? line.mergedName : ''))).toEqual([
      'Jogador 2',
      'Jogador 2',
    ])
    expect(JSON.stringify(world.db.rows('playerLinks'))).not.toContain('Seu Zé')
  })

  it("never forgets a Player held for its person's erasure", () => {
    const world = harness()
    ask(world, 'erasure-1', [group])
    world.refused('forgetPlayer', { groupId: group, playerId: people.member }, 'admin', 'conflict')
  })
})

describe('an organizer by the operator (restoreOrganizer)', () => {
  it('counts an organizer waiting to be erased as no one: the other may not leave the group to them', () => {
    const world = harness()
    world.ok('restoreOrganizer', { groupId: group, reason: 'second organizer' }, 'member')
    ask(world, 'erasure-1', [group], 'admin')
    const rows = world.snapshot()
    world.refused('updatePlayer', { playerId: people.member, role: 'member' }, 'member', 'conflict')
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-2', groupIds: [group] },
      'member',
      'conflict',
    )
    expect(world.snapshot()).toBe(rows)
  })

  it('is refused, writing nothing, while erasures are not open', () => {
    const world = harness({ open: { erasures: false } })
    const rows = world.snapshot()
    world.refused('restoreOrganizer', { groupId: group, reason: 'r' }, 'member', 'unavailable')
    expect(world.snapshot()).toBe(rows)
  })

  it('leaves a group with no organizer only when the operator names it, until a member takes it over', () => {
    const world = harness()
    world.ok(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group], orphaning: [group] },
      'admin',
    )
    world.ok(
      'erasePerson',
      { erasureId: 'erasure-1', groupIds: [group], photoIds: [], early: true, reason: 'by email' },
      'admin',
      erasureCommandId(ErasureId.parse('erasure-1')),
    )
    /* The erased organizer's Player is no organizer any more: the group has none. */
    expect(world.db.get('players', people.admin)?.standing).toMatchObject({ role: 'member' })
    const charge = {
      entryId: 'c-1',
      groupId: group,
      playerId: people.member,
      amount: 100,
      reason: 'other',
    }
    world.refused('addCharge', charge, 'member', 'forbidden')
    world.ok(
      'restoreOrganizer',
      { groupId: group, reason: 'member asked by the contact' },
      'member',
    )
    world.ok('addCharge', charge, 'member')
    /* The one who took it over is its only organizer, and the guard holds for them. */
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-2', groupIds: [group] },
      'member',
      'conflict',
    )
  })

  it("keeps the opening the erased organizer recorded: the pot's cash, under their Player", () => {
    const world = harness()
    world.ok(
      'recordOpening',
      { entryId: 'open', groupId: group, amount: 34000, date: '2026-12-01' },
      'admin',
    )
    world.ok(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group], orphaning: [group] },
      'admin',
    )
    world.ok(
      'erasePerson',
      { erasureId: 'erasure-1', groupIds: [group], photoIds: [], early: true, reason: 'by email' },
      'admin',
      erasureCommandId(ErasureId.parse('erasure-1')),
    )
    /* Money rows are never edited: the record names the Player, which stays the group's. */
    expect(world.ledger().find((entry) => entry.id === 'open')).toMatchObject({
      recordedBy: people.admin,
      amount: 34000,
    })
    expect(world.player('admin')?.personId).toBeUndefined()
    const money = world.query('groupMoney', { groupId: group }, 'member')
    expect(money.status).toBe(200)
  })

  it('makes the member acting an organizer, so the only one may be erased after', () => {
    const world = harness()
    world.refused(
      'requestErasure',
      { erasureId: 'erasure-1', groupIds: [group] },
      'admin',
      'conflict',
    )
    const added = appendsOnly(world, () => {
      world.ok(
        'restoreOrganizer',
        { groupId: group, reason: 'guardian request, checked' },
        'member',
      )
    })
    expect(added).toEqual([])
    expect(world.db.get('players', people.member)?.standing).toMatchObject({ role: 'admin' })
    world.ok('requestErasure', { erasureId: 'erasure-1', groupIds: [group] }, 'admin')
  })

  it('is refused, writing nothing, to someone outside the group and to an organizer already', () => {
    const world = harness()
    const rows = world.snapshot()
    world.refused('restoreOrganizer', { groupId: group, reason: 'r' }, 'outsider', 'notFound')
    world.refused('restoreOrganizer', { groupId: group, reason: 'r' }, 'admin', 'conflict')
    world.refused('restoreOrganizer', { groupId: group, reason: 'r' }, null, 'unauthenticated')
    expect(world.snapshot()).toBe(rows)
  })
})

describe('an invitation to someone on their way out (C27.16 crossing)', () => {
  const core = `core:${group}`
  function inviteOutsider(world: Harness) {
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-out',
        groupId: group,
        playerId: people.outsider,
        membershipId: 'm-inv-out',
        code: world.newCode('outsider'),
      },
      'admin',
    )
  }
  async function asAdmin(world: Harness, since?: { version: number; access: string }) {
    const answered = await world.backend.subjects(
      { epoch: subjectEpoch, subjects: [{ key: core, ...(since ?? {}) }] },
      people.admin,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [answer] = answered.body.subjects
    const cards = (answered.body.named.people ?? []).map((row) =>
      String(Reflect.get(Object(row), 'id')),
    )
    return { answer, cards }
  }
  function keys(rows: readonly unknown[] | undefined): string[] {
    return (rows ?? []).map((row) => String(Reflect.get(Object(row), 'id')))
  }
  /** The status of the outsider's invitation among these rows, or none. */
  function statusOf(rows: readonly unknown[] | undefined): unknown {
    const row = (rows ?? []).find((item) => Reflect.get(Object(item), 'id') === 'inv-out')
    return row === undefined ? undefined : Reflect.get(Object(row), 'status')
  }

  it('withdraws what asks them, so no card travels, by whole read, since, list and wrote; the cancel asks again', async () => {
    const world = harness({ subjects: true })
    inviteOutsider(world)
    const before = await asAdmin(world)
    if (before.answer?.kind !== 'whole') throw new Error('whole')
    expect(statusOf(before.answer.rows.groupInvitations)).toBe('pending')
    expect(before.cards).toContain(people.outsider)
    /* Every group whose invitation asks them is named, as their Players' are. */
    world.refused('requestErasure', { erasureId: 'erasure-o', groupIds: [] }, 'outsider', 'invalid')
    const sent = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'requestErasure',
            commandId: 'c-ask',
            input: { erasureId: 'erasure-o', groupIds: [group] },
          },
        ],
      },
      people.outsider,
    )
    if (sent.status !== 200) throw new Error(JSON.stringify(sent.body))
    /* What their own command wrote names nobody to them but themself. */
    const [outcome] = sent.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error('not applied')
    expect(world.db.get('groupInvitations', 'inv-out')?.status).toBe('withdrawn')
    const during = await asAdmin(world)
    if (during.answer?.kind !== 'whole') throw new Error('whole')
    expect(statusOf(during.answer.rows.groupInvitations)).toBe('withdrawn')
    expect(during.cards).not.toContain(people.outsider)
    /* A device that held it is told it was withdrawn, and gets no card. */
    const since = await asAdmin(world, {
      version: before.answer.version,
      access: before.answer.access,
    })
    /* Told as a change, or the subject sent whole again: either way it reads withdrawn. */
    const told =
      since.answer?.kind === 'since'
        ? since.answer.changed.groupInvitations
        : since.answer?.kind === 'whole'
          ? since.answer.rows.groupInvitations
          : undefined
    expect(statusOf(told)).toBe('withdrawn')
    expect(since.cards).not.toContain(people.outsider)
    /* The list as the API answers it, by the same rules: no Person, the invitation withdrawn. */
    const reader = readerOf(world.db, people.admin)
    const at = Instant.parse(world.db.get('groupInvitations', 'inv-out')?.invitedAt ?? '')
    expect(statusOf(listAsRead(reader, world.db, 'groupInvitations', at))).toBe('withdrawn')
    expect(keys(listAsRead(reader, world.db, 'people', at))).not.toContain(people.outsider)
    /* Signing in again asks again, and the card comes back. */
    world.ok('cancelErasure', { erasureId: 'erasure-o', groupIds: [group] }, 'outsider')
    const after = await asAdmin(world)
    if (after.answer?.kind !== 'whole') throw new Error('whole')
    expect(statusOf(after.answer.rows.groupInvitations)).toBe('pending')
    expect(after.cards).toContain(people.outsider)
  })

  it('cannot be sent to someone on their way out, by their Player or as a Person', () => {
    const world = harness()
    const code = world.newCode('outsider')
    world.ok('requestErasure', { erasureId: 'erasure-o', groupIds: [] }, 'outsider')
    const rows = world.snapshot()
    const asked = {
      invitationId: 'inv-out',
      groupId: group,
      playerId: people.outsider,
      membershipId: 'm-inv-out',
    }
    world.refused('inviteToGroup', { ...asked, code }, 'admin', 'notFound')
    world.refused('inviteToGroup', asked, 'admin', 'notFound')
    expect(world.snapshot()).toBe(rows)
  })

  it('is withdrawn at the erasure, and the Person reads to no one', async () => {
    const world = harness({ subjects: true })
    inviteOutsider(world)
    world.ok('requestErasure', { erasureId: 'erasure-o', groupIds: [group] }, 'outsider')
    world.ok(
      'erasePerson',
      { erasureId: 'erasure-o', groupIds: [group], photoIds: [], early: true },
      'outsider',
      erasureCommandId(ErasureId.parse('erasure-o')),
    )
    expect(world.db.get('groupInvitations', 'inv-out')?.status).toBe('withdrawn')
    expect(world.person('outsider')).toBeUndefined()
    expect((await asAdmin(world)).cards).not.toContain(people.outsider)
  })
})
