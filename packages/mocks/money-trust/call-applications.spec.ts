import {
  CallApplication,
  OpenCall,
  applicationRowsOf,
  callsHead,
  placementOf,
  toldResources,
  withApplications,
  withoutApplications,
  type Row,
  type SubjectsAnswer,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { erasureCommandId, ErasureId } from '@repo/domain'
import { repointGroup } from '@repo/rules/repoint'
import { applicationsToRows, heldCallById } from '@repo/rules/call-applications'
import { lookupIn } from '@repo/rules/subjects'
import { harness, ids, people, subjectEpoch, type Harness, type Person } from './fixture'

/*
 * Applications as rows (C30.12). A call that stores no array keeps one row
 * per person on it in `callApplications`; an application row never travels.
 * Every command on a call writes it the way the stored call keeps them, so a
 * row call never gains an array; every reader is sent the same call either
 * way, by any path (a whole read, "since", a command's `wrote`, a named
 * query); a reader hired through a row call still reads the day; and the
 * upgrade that moves the arrays to rows changes nothing anyone is sent.
 */

const core = `core:${ids.group}`
const callId = 'call-rows'
const readers = ['admin', 'member', 'guest', 'outsider', 'otherAdmin'] as const

type Mode = 'array' | 'rows'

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
  return answer?.kind === 'whole' ? answer : undefined
}

/**
 * A row call lists its applications by when each was made, an array call in
 * the order they came: the same wherever no one's time changed in place.
 * Compared by person, so the claim is the applications, not their order.
 */
function personOf(row: unknown): string {
  return String(Reflect.get(Object(row), 'playerId'))
}

function byPerson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(byPerson)
  if (typeof value !== 'object' || value === null) return value
  const entries = Object.entries(value).map(([key, inner]): [string, unknown] => {
    if (key === 'applications' && Array.isArray(inner)) {
      const list: unknown[] = inner
      return [key, [...list].sort((a, b) => personOf(a).localeCompare(personOf(b)))]
    }
    return [key, byPerson(inner)]
  })
  return Object.fromEntries(entries)
}

/** A call for two outfield players on the day ahead, in the given mode, with nobody on it yet. */
function withCall(mode: Mode): Harness {
  const world = harness({ subjects: true, shared: true })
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
  /* A new call keeps rows (row shape 17); an array call is one a build before stored. */
  if (mode === 'array') {
    const opened = world.db.get('openCalls', callId)
    if (opened === undefined) throw new Error('The call is there')
    world.db.put('openCalls', withApplications(opened, []))
    world.db.commit()
  }
  return world
}

/** Each step of a call's life, every command that writes one, a minute apart. */
const steps: readonly ((world: Harness) => void)[] = [
  (world) => {
    world.ok('applyToCall', { callId }, 'outsider')
  },
  (world) => {
    world.ok(
      'postAvailability',
      {
        availabilityId: 'free',
        role: 'outfield',
        weekdays: [4],
        periods: ['evening'],
        area: 'Tijuca',
      },
      'otherAdmin',
    )
  },
  (world) => {
    world.ok('inviteToCall', { callId, personId: people.otherAdmin }, 'admin')
  },
  (world) => {
    world.ok(
      'decideApplication',
      {
        callId,
        applicantId: people.outsider,
        decision: 'accepted',
        attendanceId: 'a-outsider',
        membershipId: 'm-outsider',
        teamId: 't-outsider',
      },
      'admin',
    )
  },
  (world) => {
    world.ok(
      'answerInvitation',
      {
        callId,
        accept: true,
        attendanceId: 'a-other',
        membershipId: 'm-other',
        teamId: 't-other',
      },
      'otherAdmin',
    )
  },
  (world) => {
    world.ok('withdrawApplication', { callId, applicantId: people.otherAdmin }, 'otherAdmin')
  },
  (world) => {
    world.ok('closeCall', { callId }, 'admin')
  },
]

/** Run the steps up to `count`, in a world of the given mode. */
function lived(mode: Mode, count = steps.length): Harness {
  const world = withCall(mode)
  steps.slice(0, count).forEach((step, index) => {
    world.at(`2026-12-09T12:${String(index + 1).padStart(2, '0')}:00.000Z`)
    step(world)
  })
  return world
}

function rowsOf(world: Harness): Row<'callApplications'>[] {
  return world.db.rows('callApplications')
}

describe('applications as rows (C30.12)', () => {
  it('opens a new call with its applications as rows, never an array (row shape 17)', () => {
    const world = harness({ subjects: true, shared: true })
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
    expect(world.db.get('openCalls', callId)).not.toHaveProperty('applications')
    world.ok('applyToCall', { callId }, 'outsider')
    expect(world.db.get('openCalls', callId)).not.toHaveProperty('applications')
    expect(world.db.rows('callApplications')).toEqual([
      expect.objectContaining({ callId, applicantId: people.outsider, status: 'pending' }),
    ])
  })

  it('writes every command on a row call as rows, never an array, holding what an array call holds', () => {
    const array = withCall('array')
    const rows = withCall('rows')
    steps.forEach((step, index) => {
      for (const world of [array, rows]) {
        world.at(`2026-12-09T12:${String(index + 1).padStart(2, '0')}:00.000Z`)
        step(world)
      }
      const stored = rows.db.get('openCalls', callId)
      expect(stored, `step ${String(index)}`).toBeDefined()
      expect(Object.keys(stored ?? {}), `step ${String(index)}`).not.toContain('applications')
      const held = array.db.get('openCalls', callId)
      expect(byPerson(heldCallById(rows.db, callId)), `step ${String(index)}`).toEqual(
        byPerson(held),
      )
      expect(rowsOf(rows).length, `step ${String(index)}`).toBe(held?.applications?.length)
      expect(rowsOf(array), `step ${String(index)}`).toEqual([])
    })
  })

  it('sends every reader the same call whether its applications are an array or rows, and never a row', async () => {
    const array = lived('array')
    const rows = lived('rows')
    /* Not vacuous: the call is sent with its people, and the applicant's own list has it. */
    const sent = (await whole(rows, 'admin', core))?.rows.openCalls ?? []
    const call = sent.map((row) => OpenCall.parse(row)).find((row) => row.id === callId)
    expect(call?.applications?.map((row) => row.playerId).sort()).toEqual(
      [people.otherAdmin, people.outsider].sort(),
    )
    expect(JSON.stringify(rows.query('myCalls', {}, 'outsider'))).toContain(callId)
    for (const as of readers) {
      const a = await whole(array, as, core)
      const r = await whole(rows, as, core)
      expect(byPerson(r?.rows), as).toEqual(byPerson(a?.rows))
      expect(Object.keys(r?.rows ?? {}), as).not.toContain('callApplications')
      for (const query of ['myCalls', 'discoverFeed'] as const) {
        expect(byPerson(rows.query(query, {}, as)), `${query} as ${as}`).toEqual(
          byPerson(array.query(query, {}, as)),
        )
      }
      expect(byPerson(rows.query('callSessions', { callIds: [callId] }, as)), as).toEqual(
        byPerson(array.query('callSessions', { callIds: [callId] }, as)),
      )
    }
  })

  it('opens the day to someone hired through a row call, as through an array call', async () => {
    for (const mode of ['array', 'rows'] as const) {
      /* Accepted, not yet the end of the call: the day is theirs to read. */
      const world = lived(mode, 4)
      const day = await whole(world, 'outsider', `day:${ids.ahead}`)
      expect(day, mode).toBeDefined()
    }
    const a = await whole(lived('array', 4), 'outsider', `day:${ids.ahead}`)
    const r = await whole(lived('rows', 4), 'outsider', `day:${ids.ahead}`)
    expect(byPerson(r?.rows)).toEqual(byPerson(a?.rows))
  })

  it('tells a change to a row call as a change of the call, to a device that holds its group', async () => {
    const world = lived('rows', 2)
    const opened = await whole(world, 'admin', core)
    if (opened === undefined) throw new Error('The organizer reads the core')
    world.at('2026-12-09T12:30:00.000Z')
    world.ok('inviteToCall', { callId, personId: people.otherAdmin }, 'admin')
    const answer = await read(world, 'admin', [
      { key: core, since: opened.version, access: opened.access },
    ])
    const [since] = answer.subjects
    if (since?.kind !== 'since') throw new Error(String(since?.kind))
    expect(Object.keys(since.changed)).not.toContain('callApplications')
    expect(Object.keys(since.gone)).not.toContain('callApplications')
    const calls = (since.changed.openCalls ?? []).map((row) => OpenCall.parse(row))
    expect(calls.map((call) => call.id)).toEqual([callId])
    const now = await whole(world, 'admin', core)
    expect(calls).toEqual(
      (now?.rows.openCalls ?? []).map((row) => OpenCall.parse(row)).filter((c) => c.id === callId),
    )
  })

  it("answers a command's sender with its call, never the rows it wrote", async () => {
    const world = withCall('rows')
    const answered = await world.backend.executeBatch(
      { commands: [{ name: 'applyToCall', commandId: 'c-apply', input: { callId } }] },
      people.outsider,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [outcome] = answered.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
    for (const entry of outcome.wrote) {
      expect(Object.keys(entry.changed), entry.subject).not.toContain('callApplications')
      expect(Object.keys(entry.gone), entry.subject).not.toContain('callApplications')
    }
    expect(rowsOf(world).map((row) => row.applicantId)).toEqual([people.outsider])
  })

  it('moves the head of everyone on a row call when the call itself changes', () => {
    for (const mode of ['array', 'rows'] as const) {
      const world = lived(mode, 5)
      const stored = world.db.get('openCalls', callId)
      if (stored === undefined) throw new Error('The call is there')
      const closed = { ...stored, status: 'closed' as const }
      expect(placementOf('openCalls', closed, lookupIn(world.db)).moves, mode).toEqual(
        [people.otherAdmin, people.outsider].sort().map(callsHead),
      )
    }
  })

  it('moves every array to rows once, and changes nothing anyone is sent', async () => {
    const world = lived('array')
    const before = await Promise.all(readers.map((as) => whole(world, as, core)))
    const entries = world.db.get('openCalls', callId)?.applications?.length ?? 0
    expect(applicationsToRows(world.db)).toEqual(['callApplications', 'openCalls'])
    world.db.commit()
    expect(world.db.rows('openCalls').every((call) => call.applications === undefined)).toBe(true)
    expect(rowsOf(world).length).toBe(entries)
    /* A second run finds no array. */
    expect(applicationsToRows(world.db)).toEqual([])
    const after = await Promise.all(readers.map((as) => whole(world, as, core)))
    readers.forEach((as, index) => {
      expect(byPerson(after[index]?.rows), as).toEqual(byPerson(before[index]?.rows))
    })
  })

  it('stops the upgrade on an applicant id with a colon or on someone twice, writing nothing', () => {
    for (const odd of ['colon', 'twice'] as const) {
      const world = lived('array', 1)
      const call = world.db.get('openCalls', callId)
      if (call?.kind !== 'session') throw new Error('The call is there')
      const first = call.applications?.[0]
      if (first === undefined) throw new Error('Someone applied')
      const extra = odd === 'colon' ? { ...first, playerId: 'p:odd' } : first
      world.db.put(
        'openCalls',
        OpenCall.parse({ ...call, applications: [...(call.applications ?? []), extra] }),
      )
      world.db.commit()
      const stored = JSON.stringify([world.db.rows('openCalls'), rowsOf(world)])
      expect(() => applicationsToRows(world.db), odd).toThrow(
        odd === 'colon' ? /colon.*call-rows p:odd/ : /twice.*call-rows p-outsider/,
      )
      expect(JSON.stringify([world.db.rows('openCalls'), rowsOf(world)]), odd).toBe(stored)
    }
  })

  it("keeps a team application's fields as a row, and folds it back as it was", () => {
    const call = withApplications(
      OpenCall.parse({
        id: 'call-teams',
        groupId: ids.group,
        policy: { kind: 'open' },
        status: 'open',
        openedAt: '2026-12-09T12:00:00.000Z',
        spots: 2,
        kind: 'competitionEntry',
        competitionId: 'cup-1',
        applications: [
          {
            playerId: people.outsider,
            teamName: 'Os de fora',
            status: 'pending',
            at: '2026-12-09T12:01:00.000Z',
          },
          {
            playerId: people.otherAdmin,
            teamName: 'Domingo',
            status: 'accepted',
            at: '2026-12-09T12:02:00.000Z',
          },
        ],
      }),
      [],
    )
    const rows = applicationRowsOf(call).map((row) => CallApplication.parse(row))
    expect(rows.map((row) => row.kind)).toEqual(['team', 'team'])
    expect(withApplications(withoutApplications(call), rows)).toEqual(call)
  })

  it('tells an application row to the change feed as the open calls, a name every build knows', () => {
    expect(toldResources(['callApplications'])).toEqual(['openCalls'])
    expect(toldResources(['callApplications', 'openCalls', 'ballots']).sort()).toEqual(
      ['competitionPolls', 'openCalls', 'polls'].sort(),
    )
  })

  it('gives up a booked place on a row call as on an array call: the spot opens, the day says out', () => {
    /* The accepted invitee withdraws (the sixth step), releasing the place they booked. */
    const array = lived('array', 6)
    const rows = lived('rows', 6)
    const held = heldCallById(rows.db, callId)
    expect(held?.applications.find((row) => row.playerId === people.otherAdmin)?.status).toBe(
      'withdrawn',
    )
    expect(byPerson(held)).toEqual(byPerson(array.db.get('openCalls', callId)))
    expect(Object.keys(rows.db.get('openCalls', callId) ?? {})).not.toContain('applications')
    expect(rows.db.get('attendances', 'a-other')).toMatchObject({ answer: 'out' })
    expect(rows.db.get('attendances', 'a-other')).toEqual(array.db.get('attendances', 'a-other'))
  })

  it("withdraws an erased person's open application on a row call, keeping the row, as on an array call", () => {
    const [array, rows] = (['array', 'rows'] as const).map((mode) => {
      const world = lived(mode, 1)
      world.ok('requestErasure', { erasureId: 'erasure-o', groupIds: [ids.group] }, 'outsider')
      world.ok(
        'erasePerson',
        { erasureId: 'erasure-o', groupIds: [ids.group], photoIds: [], early: true },
        'outsider',
        erasureCommandId(ErasureId.parse('erasure-o')),
      )
      return world
    })
    if (array === undefined || rows === undefined) throw new Error('Both worlds')
    const held = heldCallById(rows.db, callId)
    expect(held?.applications.map((row) => [row.playerId, row.status])).toEqual([
      [people.outsider, 'withdrawn'],
    ])
    expect(byPerson(held)).toEqual(byPerson(array.db.get('openCalls', callId)))
    expect(Object.keys(rows.db.get('openCalls', callId) ?? {})).not.toContain('applications')
  })

  it("re-points who invited on a row call, never the applicant or the row's key", () => {
    const moves = new Map([
      [people.admin, people.member],
      [people.otherAdmin, 'p-elsewhere'],
    ])
    const [array, rows] = (['array', 'rows'] as const).map((mode) => {
      const world = lived(mode, 3)
      repointGroup(world.db, ids.group, moves)
      world.db.commit()
      return world
    })
    if (array === undefined || rows === undefined) throw new Error('Both worlds')
    const held = heldCallById(rows.db, callId)
    expect(held?.applications.find((row) => row.playerId === people.otherAdmin)).toMatchObject({
      invitedBy: people.member,
    })
    expect(byPerson(held)).toEqual(byPerson(array.db.get('openCalls', callId)))
    expect(
      rowsOf(rows)
        .map((row) => `${row.callId}:${row.applicantId}`)
        .sort(),
    ).toEqual([`${callId}:${people.otherAdmin}`, `${callId}:${people.outsider}`].sort())
  })
})
