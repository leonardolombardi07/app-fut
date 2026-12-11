import {
  Attendance,
  PlayerCode,
  rowKey,
  type ResourceName,
  type SubjectAnswer,
  type SubjectsAnswer,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { harness, ids, people, subjectEpoch, type Harness, type Person } from './fixture'

/*
 * Who may read what, by subject (docs/design/data-loading.md sections 3 and
 * 4; architecture.md section 10's read rules), through the shared code the
 * API runs over Postgres (`answerSubjects`, `wroteFor`): a subject nobody may
 * open is answered as one that is not there; rows and fields a rule refuses
 * never travel, nor the keys of such rows when they go; and what a device
 * holds, brought up to date by "since", is what reading it whole answers.
 */

type Held = Map<string, Map<string, unknown>>

const core = `core:${ids.group}`
const history = `history:${ids.group}`
const day = `day:${ids.live}`

async function read(
  world: Harness,
  as: Person,
  subjects: { key: string; since?: number; access?: string }[],
): Promise<SubjectsAnswer> {
  const answered = await world.backend.subjects({ epoch: subjectEpoch, subjects }, people[as])
  if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
  return answered.body
}

async function whole(world: Harness, as: Person, key: string) {
  const [answer] = (await read(world, as, [{ key }])).subjects
  if (answer?.kind !== 'whole') throw new Error(`${key} as ${as}: ${String(answer?.kind)}`)
  return answer
}

function keysOf(resource: string, rows: readonly unknown[] | undefined): string[] {
  return (rows ?? []).map((row) => rowKey(resource as ResourceName, row as never))
}

function hold(answer: SubjectAnswer & { kind: 'whole' }): Held {
  const held: Held = new Map()
  for (const [resource, rows] of Object.entries(answer.rows)) {
    held.set(
      resource,
      new Map(rows.map((row) => [rowKey(resource as ResourceName, row as never), row])),
    )
  }
  return held
}

/** What a device does with a "since" answer. */
function apply(held: Held, answer: SubjectAnswer & { kind: 'since' }): void {
  for (const [resource, rows] of Object.entries(answer.changed)) {
    const map = held.get(resource) ?? new Map<string, unknown>()
    for (const row of rows) map.set(rowKey(resource as ResourceName, row as never), row)
    held.set(resource, map)
  }
  for (const [resource, keys] of Object.entries(answer.gone)) {
    for (const key of keys) held.get(resource)?.delete(key)
  }
}

function plain(held: Held): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {}
  for (const [resource, map] of [...held].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (map.size === 0) continue
    out[resource] = [...map].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, row]) => row)
  }
  return out
}

function payment(entryId: string, from: string, amount: number) {
  return { entryId, groupId: ids.group, from, to: 'pot', amount, method: 'cash' }
}

describe('opening a subject', () => {
  it('opens a group to its members and nobody else, as if it were not there', async () => {
    const world = harness({ subjects: true, folded: true })
    for (const as of ['admin', 'member', 'guest'] as const) {
      const answer = await read(world, as, [{ key: core }, { key: history }, { key: day }])
      expect(
        answer.subjects.map((subject) => subject.kind),
        as,
      ).toEqual(['whole', 'whole', 'whole'])
    }
    for (const as of ['outsider', 'otherAdmin'] as const) {
      const answer = await read(world, as, [{ key: core }, { key: history }, { key: day }])
      expect(answer.subjects, as).toEqual([
        { kind: 'missing', key: core },
        { kind: 'missing', key: history },
        { kind: 'missing', key: day },
      ])
      expect(answer.named, as).toEqual({})
    }
    const unknown = await read(world, 'member', [{ key: 'core:no-such-group' }])
    expect(unknown.subjects).toEqual([{ kind: 'missing', key: 'core:no-such-group' }])
  })

  it('opens a day to an outsider who plays it, with no money of the group: the court cost reads as none', async () => {
    const world = harness({ subjects: true, folded: true })
    world.db.put(
      'attendances',
      Attendance.parse({
        id: 'a-outsider-live',
        sessionId: ids.live,
        playerId: people.outsider,
        answer: 'in',
        answeredAt: '2026-12-09T13:00:00.000Z',
        present: null,
      }),
    )
    const played = await whole(world, 'outsider', day)
    expect(played.rows.sessions?.map((row) => (row as { courtCost: number }).courtCost)).toEqual([
      0,
    ])
    expect(played.rows.ledger).toBeUndefined()
    expect(played.rows.polls).toBeUndefined()
    const member = await whole(world, 'member', day)
    expect(member.rows.sessions?.map((row) => (row as { courtCost: number }).courtCost)).toEqual([
      12000,
    ])
    /* Another outsider, who does not play it, is told nothing of it. */
    const other = await read(world, 'otherAdmin', [{ key: day }])
    expect(other.subjects).toEqual([{ kind: 'missing', key: day }])
  })

  it("answers someone's own subject to them alone", async () => {
    const world = harness({ subjects: true, folded: true })
    expect((await whole(world, 'teen', `me:${people.teen}`)).rows.players).toBeDefined()
    const other = await read(world, 'member', [{ key: `me:${people.teen}` }])
    expect(other.subjects).toEqual([{ kind: 'missing', key: `me:${people.teen}` }])
  })
})

describe('what travels', () => {
  it("keeps a minor's date for themself and takes it off for everyone else", async () => {
    const world = harness({ subjects: true, folded: true })
    const stored = world.db.get('people', people.teen)
    expect(stored?.adultFrom).toBeDefined()
    expect((await whole(world, 'teen', `me:${people.teen}`)).rows.people).toEqual([stored])
    for (const as of ['admin', 'member'] as const) {
      const named = (await read(world, as, [{ key: core }])).named.people ?? []
      const teen = named.find((row) => rowKey('people', row as never) === people.teen)
      expect(teen, as).toBeDefined()
      expect(teen, as).not.toHaveProperty('adultFrom')
    }
    /* Rule 4: someone of another group sees no Person of ours. */
    const other =
      (await read(world, 'otherAdmin', [{ key: `core:${ids.otherGroup}` }])).named.people ?? []
    expect(keysOf('people', other)).not.toContain(people.teen)
  })

  it('travels a Person by the read rules: their code to them alone, a contact to its audience', async () => {
    const world = harness({ subjects: true, folded: true })
    const stored = world.db.get('people', people.member)
    if (stored === undefined) throw new Error('fixture: no member Person')
    world.db.put('people', {
      ...stored,
      code: PlayerCode.parse('MBR2KQDE'),
      contact: {
        whatsapp: { value: '5521990000001', audience: 'groups' },
        instagram: { value: 'bruno', audience: 'nobody' },
      },
    })
    const own = (await whole(world, 'member', `me:${people.member}`)).rows.people ?? []
    expect(own[0]).toMatchObject({ code: 'MBR2KQDE', contact: { instagram: { value: 'bruno' } } })
    const named = (await read(world, 'admin', [{ key: core }])).named.people ?? []
    const member = named.find((row) => rowKey('people', row as never) === people.member)
    expect(member).toBeDefined()
    expect(member).not.toHaveProperty('code')
    expect(member).toMatchObject({ contact: { whatsapp: { audience: 'groups' } } })
    expect(member).not.toHaveProperty('contact.instagram')
  })

  it('shows the caixa as its visibility says: everything to organizers, the rest their own and the spending', async () => {
    const world = harness({ subjects: true, folded: true })
    world.ok('registerPayment', payment('pay-member', people.member, 2400), 'admin')
    world.ok('registerPayment', payment('pay-drop-in', people.dropIn, 2500), 'admin')
    const admin = keysOf('ledger', (await whole(world, 'admin', history)).rows.ledger)
    expect(admin).toEqual(expect.arrayContaining(['pay-drop-in', 'pay-member']))
    const member = keysOf('ledger', (await whole(world, 'member', history)).rows.ledger)
    expect(member).toContain('pay-member')
    expect(member).not.toContain('pay-drop-in')
  })

  it('sends ties to organizers only, and the key of a tie gone to nobody else', async () => {
    const world = harness({ subjects: true, folded: true })
    const before = {
      admin: await whole(world, 'admin', core),
      member: await whole(world, 'member', core),
    }
    const tie = { groupId: ids.group, a: people.member, b: people.hired }
    world.ok('setTie', { ...tie, kind: 'apart' }, 'admin')
    expect((await whole(world, 'admin', core)).rows.ties).toHaveLength(1)
    expect((await whole(world, 'member', core)).rows.ties).toBeUndefined()
    world.ok('setTie', { ...tie, kind: 'none' }, 'admin')
    for (const as of ['admin', 'member'] as const) {
      const [since] = (
        await read(world, as, [{ key: core, since: before[as].version, access: before[as].access }])
      ).subjects
      if (since?.kind !== 'since') throw new Error(String(since?.kind))
      expect(since.changed.ties, as).toBeUndefined()
      if (as === 'member') expect(since.gone, as).toEqual({})
      else expect(Object.keys(since.gone), as).toEqual(['ties'])
    }
  })
})

describe('since', () => {
  it('brings what a device holds to what reading it whole answers, for every reader', async () => {
    const world = harness({ subjects: true, folded: true })
    const readers = ['admin', 'member', 'dropIn'] as const
    const held = new Map<Person, Map<string, { version: number; access: string; rows: Held }>>()
    for (const as of readers) {
      const subjects = new Map<string, { version: number; access: string; rows: Held }>()
      for (const key of [core, history, day]) {
        const answer = await whole(world, as, key)
        subjects.set(key, { version: answer.version, access: answer.access, rows: hold(answer) })
      }
      held.set(as, subjects)
    }
    /* Money in, out and taken back; an answer; a tie made and undone. */
    world.ok('registerPayment', payment('pay-1', people.member, 2400), 'admin')
    world.ok('registerPayment', payment('pay-2', people.dropIn, 2500), 'admin')
    world.ok('reverseEntry', { entryId: 'rev-1', targetId: 'pay-1' }, 'admin')
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-new', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.member, b: people.hired, kind: 'apart' },
      'admin',
    )
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.member, b: people.hired, kind: 'none' },
      'admin',
    )
    for (const as of readers) {
      for (const [key, device] of held.get(as) ?? []) {
        const [since] = (
          await read(world, as, [{ key, since: device.version, access: device.access }])
        ).subjects
        if (since?.kind !== 'since') throw new Error(`${key} as ${as}: ${String(since?.kind)}`)
        apply(device.rows, since)
        const now = await whole(world, as, key)
        expect(plain(device.rows), `${key} as ${as}`).toEqual(now.rows)
        expect(since.version, `${key} as ${as}`).toBe(now.version)
      }
    }
    /* The reversal travelled with the payment it reverses, to the one it was about. */
    const member = held.get('member')?.get(history)?.rows.get('ledger')
    expect(member?.has('rev-1')).toBe(true)
    expect(held.get('dropIn')?.get(history)?.rows.get('ledger')?.has('rev-1')).toBe(false)
  })

  it('answers whole when what the reader may see changed, or the epoch is another', async () => {
    const world = harness({ subjects: true, folded: true })
    const before = await whole(world, 'member', history)
    world.ok(
      'updateMember',
      { membershipId: `m-${people.member}-${ids.group}`, role: 'admin' },
      'admin',
    )
    const [promoted] = (
      await read(world, 'member', [{ key: history, since: before.version, access: before.access }])
    ).subjects
    expect(promoted?.kind).toBe('whole')
    const other = await world.backend.subjects(
      { epoch: 'another', subjects: [{ key: history, since: 0, access: before.access }] },
      people.member,
    )
    expect(other.status === 200 ? other.body.subjects[0]?.kind : other.status).toBe('whole')
  })
})

describe('what a command wrote', () => {
  it("answers each command's rows to its sender, cut as a read, and a repeat as nothing", async () => {
    const world = harness({ subjects: true, folded: true })
    const answered = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'answerSession',
            commandId: 'c-1',
            input: {
              attendanceId: 'a-ahead-1',
              sessionId: ids.ahead,
              playerId: people.member,
              answer: 'in',
            },
          },
          {
            name: 'answerSession',
            commandId: 'c-1',
            input: {
              attendanceId: 'a-ahead-1',
              sessionId: ids.ahead,
              playerId: people.member,
              answer: 'in',
            },
          },
          {
            name: 'registerPayment',
            commandId: 'c-2',
            input: payment('pay-x', people.member, 100),
          },
        ],
      },
      people.member,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [first, repeat, refused] = answered.body.outcomes
    expect(first?.outcome).toBe('applied')
    if (first?.outcome !== 'applied') return
    expect(first.wrote.map((entry) => entry.subject)).toContain(`day:${ids.ahead}`)
    const entry = first.wrote.find((wrote) => wrote.subject === `day:${ids.ahead}`)
    expect(keysOf('attendances', entry?.changed.attendances)).toEqual(['a-ahead-1'])
    expect(entry?.access).toBe((await whole(world, 'member', `day:${ids.ahead}`)).access)
    expect(repeat).toEqual({ outcome: 'applied', commandId: 'c-1', wrote: [] })
    /* A member records no money: refused on its own, and nothing written. */
    expect(refused).toMatchObject({ outcome: 'refused', commandId: 'c-2', status: 403 })
    expect(world.ledger().some((row) => row.id === 'pay-x')).toBe(false)
  })
})

describe('a page of history, narrowed', () => {
  async function page(world: Harness, as: Person, resource: string, query: string) {
    const params = new URLSearchParams(query)
    return await world.backend.historyPage(
      resource,
      { subject: history, before: null, limit: 50, params },
      people[as],
    )
  }
  function idsOf(answer: Awaited<ReturnType<typeof page>>): string[] {
    if (answer.status !== 200) return []
    return keysOf('ledger', answer.body.rows).sort()
  }

  it("answers a player's money with the reversals of it, cut as the history is", async () => {
    const world = harness({ subjects: true, folded: true })
    world.ok('registerPayment', payment('pay-member', people.member, 2400), 'admin')
    world.ok('registerPayment', payment('pay-drop-in', people.dropIn, 2500), 'admin')
    world.ok('reverseEntry', { entryId: 'rev-member', targetId: 'pay-member' }, 'admin')
    world.ok('reverseEntry', { entryId: 'rev-drop-in', targetId: 'pay-drop-in' }, 'admin')
    const theirs = idsOf(await page(world, 'admin', 'ledger', `player=${people.member}`))
    expect(theirs).toEqual(['pay-member', 'rev-member'])
    /* A member asking for someone else's money gets none of it: the cut still holds. */
    const asked = idsOf(await page(world, 'member', 'ledger', `player=${people.dropIn}`))
    expect(asked).not.toContain('pay-drop-in')
    expect(asked).not.toContain('rev-drop-in')
  })

  it('refuses a filter the history does not take, never answering it unfiltered', async () => {
    const world = harness({ subjects: true, folded: true })
    expect((await page(world, 'admin', 'ledger', 'reviewer=x')).status).toBe(400)
    expect((await page(world, 'admin', 'ledger', 'player=a&player=b')).status).toBe(400)
    expect((await page(world, 'admin', 'overrides', 'player=x')).status).toBe(200)
  })

  it("counts a payment of a fee in the fee's day, as the caixa does", async () => {
    const world = harness({ subjects: true, folded: true })
    const fee = { groupId: ids.group, playerId: people.member, amount: 2400, reason: 'dropIn' }
    world.ok('addCharge', { ...fee, entryId: 'fee-live', sessionId: ids.live }, 'admin')
    world.ok('addCharge', { ...fee, entryId: 'fee-other' }, 'admin')
    world.ok(
      'registerPayment',
      { ...payment('pay-fee', people.member, 2400), settles: 'fee-live' },
      'admin',
    )
    world.ok(
      'registerPayment',
      { ...payment('pay-loose', people.member, 2400), sessionId: ids.ahead },
      'admin',
    )
    world.ok('reverseEntry', { entryId: 'rev-fee', targetId: 'pay-fee' }, 'admin')
    const day = idsOf(await page(world, 'admin', 'ledger', `session=${ids.live}`))
    expect(day).toEqual(['fee-live', 'pay-fee', 'rev-fee'])
    const ahead = idsOf(await page(world, 'admin', 'ledger', `session=${ids.ahead}`))
    expect(ahead).toEqual(['pay-loose'])
  })

  it("answers a rateio's own spending and payments, never a fee", async () => {
    const world = harness({ subjects: true, folded: true })
    world.ok(
      'createPool',
      { poolId: 'pool-bbq', groupId: ids.group, name: 'Churrasco', members: [people.member] },
      'admin',
    )
    const spend = {
      groupId: ids.group,
      category: 'food',
      amount: 3000,
      paidBy: 'pot',
      date: '2026-12-01',
      split: { method: 'equal', among: [people.member] },
    }
    world.ok('recordExpense', { ...spend, entryId: 'bbq', poolId: 'pool-bbq' }, 'admin')
    world.ok('recordExpense', { ...spend, entryId: 'not-bbq' }, 'admin')
    world.ok(
      'registerPayment',
      { ...payment('pay-bbq', people.member, 3000), poolId: 'pool-bbq' },
      'admin',
    )
    world.ok(
      'addCharge',
      {
        groupId: ids.group,
        playerId: people.member,
        amount: 100,
        reason: 'other',
        entryId: 'fee-x',
      },
      'admin',
    )
    expect(idsOf(await page(world, 'admin', 'ledger', 'pool=pool-bbq'))).toEqual(['bbq', 'pay-bbq'])
  })

  it("cuts by calendar day in the group's zone, an expense on its own date", async () => {
    /* 01:00 UTC on the 11th is still the evening of the 10th in Sao Paulo. */
    const world = harness({ subjects: true, folded: true })
    world.at('2026-12-11T01:00:00.000Z')
    world.ok('registerPayment', payment('pay-night', people.member, 2400), 'admin')
    world.ok(
      'recordExpense',
      {
        entryId: 'court-early',
        groupId: ids.group,
        category: 'court',
        amount: 12000,
        paidBy: 'pot',
        date: '2026-12-01',
        split: { method: 'equal', among: ['pot'] },
      },
      'admin',
    )
    const on10 = idsOf(await page(world, 'admin', 'ledger', 'from=2026-12-10&to=2026-12-10'))
    expect(on10).toEqual(['pay-night'])
    const inUtc = idsOf(await page(world, 'admin', 'ledger', 'from=2026-12-11&zone=UTC'))
    expect(inUtc).toEqual(['pay-night'])
    expect(idsOf(await page(world, 'admin', 'ledger', 'to=2026-12-05'))).toEqual(['court-early'])
  })

  it('refuses a day range that is not one, or on a history it does not cut', async () => {
    const world = harness({ subjects: true, folded: true })
    for (const query of [
      'from=2026-13-01',
      'to=yesterday',
      'from=2026-12-01&zone=Mars/Base',
      'zone=UTC',
    ]) {
      expect((await page(world, 'admin', 'ledger', query)).status, query).toBe(400)
    }
    expect((await page(world, 'admin', 'overrides', 'from=2026-12-01')).status).toBe(400)
    expect((await page(world, 'admin', 'reviews', 'pool=x')).status).toBe(400)
  })
})
