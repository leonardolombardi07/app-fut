import { balances } from '@repo/domain'
import { describe, expect, it } from 'vitest'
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
    /* The other group's organizer looks the member up by the code they were given. */
    function found() {
      const answer = world.query('findPeople', { groupId: other, text: 'BRUN2345' }, 'otherAdmin')
      return 'body' in answer && 'result' in answer.body ? JSON.stringify(answer.body.result) : ''
    }
    expect(found()).toContain(people.member)
    ask(world, 'erasure-1', [group])
    expect(world.person('member')?.code).toBeUndefined()
    expect(found()).not.toContain(people.member)
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group] }, 'member')
    expect(world.person('member')?.code).toBe('BRUN2345')
    expect(found()).toContain(people.member)
  })

  it('stays with whoever took it meanwhile: the cancel gives none back', () => {
    const world = harness({ shared: true })
    world.ok('setPersonCode', { code: 'BRUN2345' }, 'member')
    ask(world, 'erasure-1', [group, other])
    world.ok('setPersonCode', { code: 'BRUN2345' }, 'outsider')
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds: [group, other] }, 'member')
    expect(world.person('member')?.code).toBeUndefined()
    expect(world.person('outsider')?.code).toBe('BRUN2345')
    expect(world.player('member')?.personId).toBe(people.member)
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
