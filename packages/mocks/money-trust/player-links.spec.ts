import { Instant, PlayerId, balances, queries, unlinkNotices, type PlayerLink } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { linkOfferOf } from '../src/queries'
import { harness, ids, people, subjectEpoch, type Harness, type Person } from './fixture'

/*
 * Linking, unlinking and joining Players, as the owner answered them on
 * 2026-12-12 (docs/design/notes/w25-link-players.md, section 3): before
 * taking a Player the person reads four facts served by the API and nothing
 * more (decision 4); a linked Player is joined only by the person's
 * acceptance (5); starting from another group's Player copies its photo as a
 * file of its own (6); a join asks first, is written to the group's log and
 * tells no one else (7); each link, unlink and join is a line of that log,
 * read by the group's organizers and the person it names (8).
 */

const group = ids.group
const other = ids.otherGroup

function charge(entryId: string, groupId: string, playerId: string, amount: number) {
  return { entryId, groupId, playerId, amount, reason: 'other' }
}

/** A Player of the group's own, unlinked, as a link brings someone in. */
function walkIn(world: Harness, code: string, playerId: string, sessionId: string = ids.ahead) {
  world.ok('createInvite', { inviteId: code, groupId: group, requires: 'nothing' }, 'admin')
  world.ok(
    'joinByInvite',
    {
      inviteId: code,
      playerId,
      membershipId: `m-${playerId}`,
      attendanceId: `a-${playerId}`,
      firstName: 'Novo',
      goalkeeper: false,
      answer: 'in',
      sessionId,
      phoneConfirmed: false,
    },
    null,
  )
}

/** Someone with no Player in the group, reached by the code they handed over, offered `playerId`. */
function offerToOtherAdmin(world: Harness, invitationId: string, playerId: string) {
  const code = world.person('otherAdmin')?.code ?? world.newCode('otherAdmin')
  world.ok(
    'inviteToGroup',
    {
      invitationId,
      groupId: group,
      playerId: people.otherAdmin,
      membershipId: `m-${invitationId}`,
      code,
      linkPlayerId: playerId,
    },
    'admin',
  )
}

function lines(world: Harness): PlayerLink[] {
  return world.db.rows('playerLinks')
}

/** A line as the test compares it: without the id and instant the server gives it. */
function said(line: PlayerLink | undefined) {
  if (line === undefined) return undefined
  return Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'id' && key !== 'at'))
}

describe('the log of links (decisions 7 and 8)', () => {
  it('writes one line for each link, unlink and join, and none for a refusal', () => {
    const world = harness()
    walkIn(world, 'abcd1001', 'p-record')
    offerToOtherAdmin(world, 'inv-1', 'p-record')
    world.ok('linkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    expect(lines(world).map(said)).toEqual([
      {
        kind: 'linked',
        groupId: group,
        playerId: 'p-record',
        personId: people.otherAdmin,
        via: 'invitation',
      },
    ])

    /* A member may not undo it: refused, and no line. */
    world.refused('unlinkPlayer', { playerId: 'p-record' }, 'member', 'forbidden')
    /* An organizer within 30 days: who undid it is kept. */
    world.ok('unlinkPlayer', { playerId: 'p-record' }, 'admin')
    expect(said(lines(world).at(-1))).toEqual({
      kind: 'unlinked',
      groupId: group,
      playerId: 'p-record',
      personId: people.otherAdmin,
      by: people.admin,
    })

    /* The person themself: no organizer named. */
    offerToOtherAdmin(world, 'inv-2', 'p-record')
    world.ok('linkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    world.ok('unlinkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    expect(said(lines(world).at(-1))).toEqual({
      kind: 'unlinked',
      groupId: group,
      playerId: 'p-record',
      personId: people.otherAdmin,
    })
    expect(lines(world)).toHaveLength(4)
  })

  it('keeps who went in a join, by an organizer or by the person accepting', () => {
    const world = harness()
    walkIn(world, 'abcd1002', 'p-twice')
    const ledger = JSON.stringify(world.ledger())
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.guest, merge: 'p-twice' },
      'member',
      'forbidden',
    )
    expect(lines(world)).toEqual([])
    world.ok('mergePlayers', { groupId: group, keep: people.guest, merge: 'p-twice' }, 'admin')
    expect(lines(world).map(said)).toEqual([
      {
        kind: 'joined',
        groupId: group,
        playerId: people.guest,
        merged: 'p-twice',
        mergedName: 'Novo',
        by: people.admin,
      },
    ])
    /* A join tells no one else: the money rows of others are as they were (decision 7). */
    expect(JSON.stringify(world.ledger())).toBe(ledger)

    /* The member is in the group already: taking the Player offered joins the two. */
    walkIn(world, 'abcd1003', 'p-offered')
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-3',
        groupId: group,
        playerId: people.member,
        membershipId: 'm-inv-3',
        linkPlayerId: 'p-offered',
      },
      'admin',
    )
    world.ok('linkPlayer', { playerId: 'p-offered' }, 'member')
    expect(lines(world).slice(1).map(said)).toEqual([
      {
        kind: 'joined',
        groupId: group,
        playerId: people.member,
        merged: 'p-offered',
        mergedName: 'Novo',
        personId: people.member,
      },
      {
        kind: 'linked',
        groupId: group,
        playerId: people.member,
        personId: people.member,
        via: 'invitation',
      },
    ])
  })

  it('is never joined by an organizer alone when either Player is linked (decision 5)', () => {
    const world = harness()
    walkIn(world, 'abcd1004', 'p-record')
    offerToOtherAdmin(world, 'inv-4', 'p-record')
    world.ok('linkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    world.refused(
      'mergePlayers',
      { groupId: group, keep: people.guest, merge: 'p-record' },
      'admin',
      'forbidden',
    )
  })

  it('is read by the organizers and by the person a line names, nobody else', async () => {
    const world = harness({ subjects: true })
    walkIn(world, 'abcd1005', 'p-record')
    offerToOtherAdmin(world, 'inv-5', 'p-record')
    world.ok('linkPlayer', { playerId: 'p-record' }, 'otherAdmin')
    world.ok('unlinkPlayer', { playerId: 'p-record' }, 'admin')

    async function linesIn(as: Person, key: string): Promise<unknown[] | 'missing'> {
      const answered = await world.backend.subjects(
        { epoch: subjectEpoch, subjects: [{ key }] },
        people[as],
      )
      if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
      const [answer] = answered.body.subjects
      if (answer?.kind === 'missing') return 'missing'
      if (answer?.kind !== 'whole') throw new Error(`${key} as ${as}: ${String(answer?.kind)}`)
      return answer.rows.playerLinks ?? []
    }

    expect(await linesIn('admin', `core:${group}`)).toHaveLength(2)
    /* Members of the group read nothing of it, a member who organizes another group included. */
    expect(await linesIn('member', `core:${group}`)).toEqual([])
    expect(await linesIn('guest', `core:${group}`)).toEqual([])
    /* The person, no longer in the group, reads the lines that name them in their own subject. */
    expect(await linesIn('otherAdmin', `core:${group}`)).toBe('missing')
    const theirs = await linesIn('otherAdmin', `me:${people.otherAdmin}`)
    expect(theirs).toHaveLength(2)
    /* Nobody else's own subject holds them. */
    expect(await linesIn('member', `me:${people.member}`)).toEqual([])

    /* Their Voce tells them an organizer undid it, for the weeks after only. */
    const now = Instant.parse(world.now().toISOString())
    const mine = new Set([people.otherAdmin])
    expect(unlinkNotices(theirs as PlayerLink[], mine, now)).toHaveLength(1)
    const later = Instant.parse('2027-02-01T12:00:00.000Z')
    expect(unlinkNotices(theirs as PlayerLink[], mine, later)).toEqual([])
  })
})

describe('what a person reads before taking a Player (decision 4)', () => {
  function offerSummary(world: Harness, as: Person, invitationId: string) {
    const answer = world.query('linkOffer', { invitationId }, as)
    return answer.status === 200 && 'result' in answer.body
      ? answer.body.result
      : { refused: 'error' in answer.body ? answer.body.error.code : answer.status }
  }

  it('is the group, the name it uses, the days and the balance: nothing else', () => {
    const world = harness()
    world.ok('addCharge', charge('fee-guest', group, people.guest, 2500), 'admin')
    /* A day the guest played: a goal in the day's tally, the day over. */
    world.ok(
      'saveTally',
      {
        tallyId: 'tally-guest',
        sessionId: ids.live,
        at: world.now().toISOString(),
        seq: 0,
        totalGoals: 1,
        scorers: [{ playerId: people.guest, goals: 1 }],
      },
      'admin',
    )
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-guest', courtEntryId: 'court-guest' },
      'admin',
    )
    offerToOtherAdmin(world, 'inv-6', people.guest)
    const summary = offerSummary(world, 'otherAdmin', 'inv-6')
    const groupName = world.db.get('groups', group)?.name
    /* The caixa's own projection: the charge and the guest's share of the court. */
    const balance = balances(world.ledger().filter((row) => row.groupId === group)).get(
      PlayerId.parse(people.guest),
    )
    expect(balance).toBeGreaterThan(2500)
    expect(summary).toEqual({
      groupId: group,
      groupName,
      name: 'Fabio',
      days: 1,
      balance,
    })
    /* The claim link's page is served the same four facts (`claimPreview` in the API). */
    expect(linkOfferOf(world.db, world.now(), people.guest)).toEqual(summary)

    /* Once taken, the days are the ones their career counts in that group. */
    world.ok('linkPlayer', { playerId: people.guest }, 'otherAdmin')
    const career = world.query('career', {}, 'otherAdmin')
    if (career.status !== 200 || !('result' in career.body)) throw new Error('no career')
    const days =
      queries.career.output.parse(career.body.result).groups.find((row) => row.groupId === group)
        ?.days ?? 0
    expect(queries.linkOffer.output.parse(summary).days).toBe(days)
  })

  it('is answered only to the person asked, while the offer waits', () => {
    const world = harness()
    offerToOtherAdmin(world, 'inv-7', people.guest)
    for (const as of ['admin', 'member', 'guest', 'outsider'] as const) {
      expect(offerSummary(world, as, 'inv-7'), as).toEqual({ refused: 'notFound' })
    }
    expect(offerSummary(world, 'otherAdmin', 'no-such')).toEqual({ refused: 'notFound' })
    /* An invitation that offers no Player has nothing to summarise. */
    const code = world.newCode('admin')
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-plain',
        groupId: other,
        playerId: people.admin,
        membershipId: 'm-inv-plain',
        code,
      },
      'otherAdmin',
    )
    expect(offerSummary(world, 'admin', 'inv-plain')).toEqual({ refused: 'notFound' })
    /* Declined, it is closed: nothing more is read. */
    world.ok('answerGroupInvitation', { invitationId: 'inv-7', accept: false }, 'otherAdmin')
    expect(offerSummary(world, 'otherAdmin', 'inv-7')).toEqual({ refused: 'notFound' })
  })
})

describe('the join, before it is confirmed (decision 7)', () => {
  it('shows each side and a day both were there, to organizers only', () => {
    const world = harness()
    walkIn(world, 'abcd1008', 'p-same-day', ids.live)
    world.ok('addCharge', charge('fee-same-day', group, 'p-same-day', 1500), 'admin')
    const input = { groupId: group, keep: people.guest, merge: 'p-same-day' }
    const answer = world.query('joinPreview', input, 'admin')
    expect(answer.status).toBe(200)
    if (!('result' in answer.body)) throw new Error('refused')
    const preview = queries.joinPreview.output.parse(answer.body.result)
    const [keep, merge] = preview.players
    expect(keep?.playerId).toBe(people.guest)
    expect(merge).toMatchObject({ playerId: 'p-same-day', balance: 1500 })
    expect(preview.metOn).toEqual({ kind: 'session', sessionId: ids.live })
    /* And the join it previews is refused for that day. */
    world.refused('mergePlayers', input, 'admin', 'conflict')

    for (const as of ['member', 'guest'] as const) {
      const refused = world.query('joinPreview', input, as)
      expect(refused.status, as).toBe(403)
    }
    expect(world.query('joinPreview', input, 'otherAdmin').status).toBe(404)
    const elsewhere = { groupId: group, keep: people.guest, merge: `${people.member}~${other}` }
    expect(world.query('joinPreview', elsewhere, 'admin').status).toBe(404)
  })
})

describe("copying a photo when starting from another group's Player (decision 6)", () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).buffer

  /** The member, an organizer of the other group, made an organizer here too; the guest pictured. */
  async function pictured(): Promise<Harness> {
    const world = harness({ shared: true })
    world.ok('updatePlayer', { playerId: people.member, role: 'admin' }, 'admin')
    const uploaded = await world.backend.uploadPhoto(
      { id: 'ph-guest', playerId: people.guest, contentType: 'image/jpeg', bytes },
      people.admin,
    )
    expect(uploaded).toEqual({ status: 204 })
    world.ok('updatePlayer', { playerId: people.guest, photo: 'ph-guest' }, 'admin')
    return world
  }

  function copy(id: string, playerId = 'p-new', from: string = people.guest) {
    return { id, playerId, from }
  }

  it('copies the bytes as a new photo of the Player about to be added, then adds it', async () => {
    const world = await pictured()
    expect(await world.backend.copyPhoto(copy('ph-copy'), people.member)).toEqual({ status: 204 })
    expect(world.db.get('photos', 'ph-copy')).toMatchObject({ playerId: 'p-new', size: 8 })
    const copied = await world.backend.downloadPhoto('ph-copy')
    expect(new Uint8Array(copied?.bytes ?? new ArrayBuffer(0))).toEqual(new Uint8Array(bytes))
    /* The same copy again is one photo. */
    expect(await world.backend.copyPhoto(copy('ph-copy'), people.member)).toEqual({ status: 204 })
    expect(world.db.rows('photos').filter((row) => row.id === 'ph-copy')).toHaveLength(1)

    world.ok(
      'addPlayers',
      {
        groupId: other,
        players: [
          {
            playerId: 'p-new',
            membershipId: 'm-p-new',
            firstName: 'Gil',
            photo: 'ph-copy',
            from: { playerId: people.guest, take: ['firstName'] },
          },
        ],
      },
      'member',
    )
    expect(world.db.get('players', 'p-new')?.photo).toBe('ph-copy')
    /* Removing the group's own picture leaves the copy: they share nothing. */
    world.ok('updatePlayer', { playerId: people.guest, photo: null }, 'admin')
    expect(world.db.get('players', 'p-new')?.photo).toBe('ph-copy')
    expect(await world.backend.downloadPhoto('ph-copy')).toBeDefined()
    /* No money row names the new Player. */
    expect(JSON.stringify(world.ledger())).not.toContain('p-new')
  })

  it('copies a birth date from the stored row whole, never from what a reader was shown (C29.3)', async () => {
    const world = await pictured()
    const guest = world.db.get('players', people.guest)
    if (guest === undefined) throw new Error('fixture: no guest')
    world.db.put('players', { ...guest, birthDate: '1994-08-17' })
    world.ok(
      'addPlayers',
      {
        groupId: other,
        players: [
          {
            playerId: 'p-new',
            membershipId: 'm-p-new',
            firstName: 'Gil',
            from: { playerId: people.guest, take: ['birthDate'] },
          },
        ],
      },
      'member',
    )
    expect(world.db.get('players', 'p-new')?.birthDate).toBe('1994-08-17')
  })

  it("never lets an organizer write a linked Player's birth date, so a shortened one cannot go back (C29.3)", async () => {
    const world = await pictured()
    expect(world.db.get('players', people.member)?.personId).toBeDefined()
    expect(world.db.get('players', people.guest)?.personId).toBeUndefined()
    /* The organizer reads only the year and month of a linked Player's date: any date they send is refused. */
    world.refused(
      'updatePlayer',
      { playerId: people.member, birthDate: '1990-03' },
      'admin',
      'forbidden',
    )
    world.refused(
      'updatePlayer',
      { playerId: people.member, birthDate: null },
      'admin',
      'forbidden',
    )
    /* An unlinked Player's date is the group's, read whole by whoever edits the roster. */
    world.ok('updatePlayer', { playerId: people.guest, birthDate: '1994-08-17' }, 'admin')
    expect(world.db.get('players', people.guest)?.birthDate).toBe('1994-08-17')
  })

  it('is refused, as no such Player, from a group the actor does not run, and writes nothing', async () => {
    const world = await pictured()
    const before = world.snapshot()
    for (const as of ['otherAdmin', 'guest', 'outsider'] as const) {
      const answer = await world.backend.copyPhoto(copy(`ph-${as}`), people[as])
      expect(answer.status, as).toBe(404)
    }
    expect(world.snapshot()).toBe(before)
  })

  /* A minor's face is refused too (`isMinorOn`), which C24.2 switched off: age is ignored for now. */
  it('never copies onto a Player that exists, nor a picture that is not there', async () => {
    const world = await pictured()
    const before = world.snapshot()
    const none = await world.backend.copyPhoto(
      copy('ph-none', 'p-new', people.hired),
      people.member,
    )
    expect(none.status).toBe(404)
    const existing = await world.backend.copyPhoto(copy('ph-over', people.hired), people.member)
    expect(existing.status).toBe(400)
    expect(world.snapshot()).toBe(before)
  })
})
