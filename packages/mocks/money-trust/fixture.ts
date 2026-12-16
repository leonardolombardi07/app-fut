import {
  reasonOnWire,
  resourceNames,
  type Reason,
  rowKey,
  type CommandName,
  type Membership,
  type Player,
  type PlayerCode,
  type QueryName,
} from '@repo/domain'
import { type z } from 'zod'
import { expect } from 'vitest'
import {
  createMockBackend,
  mintsCodesFor,
  type ApiResponse,
  type OpenAreas,
} from '@repo/rules/backend'
import { memoryAnswers } from '@repo/rules/memory-answers'
import { runScopedSync, ScopedCopy, type Pass } from '@repo/rules/scoped-run'
import { createSubjectLog } from '@repo/rules/subjects'
import { createDb, wasApplied } from '@repo/rules/db'
import { Seed } from '@repo/rules/store-shape'
import { seedPeople, type SeedSomeone } from '../src/seed-people'

/*
 * A small world of its own for the money and trust suite: one group with
 * every kind of member, another group beside it, one pelada being played and
 * one ahead. Written by hand, not taken from `createSeed`, so a change to the
 * prototype's scenario never moves these tests. The clock is fixed and ids
 * are counted, so a run is the same every time.
 */

export const start = '2026-12-10T23:30:00.000Z'

/** The epoch of the subject log, when the harness keeps one. */
export const subjectEpoch = 'epoch-1'

export const ids = {
  group: 'group-1',
  otherGroup: 'group-2',
  venue: 'venue-1',
  /** Being played: who was there pays the court. */
  live: 'session-live',
  /** Ahead, free, with nobody answered yet. */
  ahead: 'session-ahead',
  otherLive: 'session-other',
} as const

/** Who is who in `ids.group`, by how they stand and how they pay. */
export const people = {
  admin: 'p-admin',
  /** A member whose billing nobody set: pays the court like anyone not left out. */
  member: 'p-member',
  monthly: 'p-monthly',
  hired: 'p-hired',
  dropIn: 'p-drop-in',
  /** Marked a guest; an unclaimed profile, as someone who came by a link. */
  guest: 'p-guest',
  /** A member recorded as a minor (18 on 2027-03-01); age is ignored, so treated as an adult. */
  teen: 'p-teen',
  /** In the app, in no group of ours. */
  outsider: 'p-outsider',
  /** The organizer of `ids.otherGroup`, and nothing in ours. */
  otherAdmin: 'p-other-admin',
} as const
export type Person = keyof typeof people

const joinedAt = '2026-01-01T12:00:00.000Z'

function player(
  id: string,
  firstName: string,
  more: Partial<z.input<typeof Player>> = {},
  account: SeedSomeone['account'] = 'claimed',
): SeedSomeone {
  return { record: { id, firstName, ageBand: 'adult', ...more }, account }
}

function membership(
  playerId: string,
  role: z.input<typeof Membership>['role'],
  billing: z.input<typeof Membership>['billing'],
  groupId: string = ids.group,
): z.input<typeof Membership> {
  return {
    id: `m-${playerId}-${groupId}`,
    groupId,
    playerId,
    role,
    billing,
    attributes: {},
    joinedAt,
  }
}

function group(id: string, name: string) {
  return {
    id,
    name,
    slots: [{ id: `slot-${id}`, weekday: 4, startTime: '20:00', venueId: ids.venue }],
    monthlyFee: 12000,
    dropInFee: 2500,
    entryPolicy: { kind: 'open' },
    ledger: { recording: 'organizers', visibility: 'spending' },
    createdAt: joinedAt,
  }
}

function session(id: string, groupId: string, more: object) {
  return {
    id,
    groupId,
    venueId: ids.venue,
    startsAt: '2026-12-10T22:00:00.000Z',
    playersPerTeam: 5,
    matchMinutes: 10,
    ...more,
  }
}

/** Answered "in" a minute apart, in this order: the seventh waits for a place. */
function answers(sessionId: string, inOrder: readonly string[], absent: readonly string[]) {
  return inOrder.map((playerId, index) => ({
    id: `a-${sessionId}-${playerId}`,
    sessionId,
    playerId,
    answer: 'in',
    answeredAt: `2026-12-09T12:${String(index).padStart(2, '0')}:00.000Z`,
    present: absent.includes(playerId) ? false : null,
  }))
}

/**
 * The world, its people written as Players of each group and a Person for
 * each account (`seedPeople`); `shared`: the member is also an organizer of
 * `ids.otherGroup`, a Person with a Player in each, as one account holder is
 * in both of production's live groups. The outsider has an account and no
 * group: a Person only.
 */
function world(shared = false): Seed {
  const empty = Object.fromEntries(resourceNames.map((name) => [name, []]))
  const someone = [
    player(people.admin, 'Ada'),
    player(people.member, 'Bruno'),
    player(people.monthly, 'Caio'),
    player(people.hired, 'Davi', { position: 'goalkeeper' }),
    player(people.dropIn, 'Edu'),
    player(people.guest, 'Fabio', {}, 'guest'),
    player(people.teen, 'Gui', { ageBand: 'teen', adultFrom: '2027-03-01' }),
    player(people.outsider, 'Hugo'),
    player(people.otherAdmin, 'Iara'),
  ]
  const memberships = [
    membership(people.admin, 'admin', 'unset'),
    membership(people.member, 'member', 'unset'),
    membership(people.monthly, 'member', 'monthly'),
    membership(people.hired, 'member', 'hired'),
    membership(people.dropIn, 'member', 'dropIn'),
    membership(people.guest, 'guest', 'unset'),
    membership(people.teen, 'member', 'unset'),
    membership(people.otherAdmin, 'admin', 'unset', ids.otherGroup),
    ...(shared ? [membership(people.member, 'admin', 'unset', ids.otherGroup)] : []),
  ]
  const placed = seedPeople({ someone, memberships, photos: [] })
  const input: Record<string, unknown[]> = {
    players: placed.players,
    people: placed.people,
    groups: [group(ids.group, 'Quinta'), group(ids.otherGroup, 'Domingo')],
    /* Where both groups play: what a venue's agenda tells, and to whom. */
    venues: [
      {
        id: ids.venue,
        name: 'Arena',
        neighborhood: 'Tijuca',
        city: 'Rio de Janeiro',
        courts: [{ id: 'court-1', name: 'Quadra 1', format: 'society' }],
      },
    ],
    sessions: [
      session(ids.live, ids.group, { status: 'live', capacity: 6, courtCost: 12000 }),
      session(ids.ahead, ids.group, {
        status: 'scheduled',
        startsAt: '2026-12-17T22:00:00.000Z',
        courtCost: 0,
      }),
      session(ids.otherLive, ids.otherGroup, { status: 'live', courtCost: 8000 }),
    ],
    attendances: [
      /* The admin answered but did not come; the teen is seventh and waits. */
      ...answers(
        ids.live,
        [
          people.member,
          people.monthly,
          people.hired,
          people.dropIn,
          people.guest,
          people.admin,
          people.teen,
        ],
        [people.admin],
      ),
      ...answers(ids.otherLive, [people.otherAdmin], []),
    ],
  }
  return Seed.parse({ ...empty, ...input })
}

type Refusal = { status: number; code: string; reason?: unknown }

/** A value as text with its keys sorted: two rows equal as data compare equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner === null || typeof inner !== 'object' || Array.isArray(inner)
      ? inner
      : Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1))),
  )
}

/** Every row and tombstone of the store, by resource and key, as text. */
function stateOf(db: ReturnType<typeof createDb>): Map<string, string> {
  const state = new Map<string, string>()
  for (const name of resourceNames) {
    for (const row of db.rows(name)) state.set(`${name}\u0000${rowKey(name, row)}`, canonical(row))
  }
  for (const deletion of db.deletions()) {
    state.set(`tombstone\u0000${deletion.kind}\u0000${deletion.id}`, canonical(deletion))
  }
  return state
}

/** What a scoped pass leaves the store as, over the store before it. */
function afterPass(
  before: ReadonlyMap<string, string>,
  pass: Pass,
): Map<string, string | undefined> {
  const after = new Map<string, string | undefined>()
  for (const [name, puts] of pass.puts) {
    for (const [key, put] of puts) {
      after.set(`${name}\u0000${key}`, 'row' in put ? canonical(put.row) : undefined)
    }
  }
  for (const [tag, deletion] of pass.deletions) {
    after.set(`tombstone\u0000${tag}`, deletion === null ? undefined : canonical(deletion))
  }
  for (const key of after.keys())
    if (!before.has(key) && after.get(key) === undefined) after.delete(key)
  return after
}

/**
 * The backend over a fresh copy of the world, with a clock the test moves.
 * `shared`: the member is in both groups too, a Person with a Player in each.
 */
export function harness(
  options: {
    simulatedChecks?: boolean
    shared?: boolean
    subjects?: boolean
    /** The areas open here; erasures and the count of voices by default, as the suite proves them. */
    open?: Partial<OpenAreas>
  } = {},
) {
  const open = { erasures: true, voiceCount: true, ...options.open }
  let clock = Date.parse(start)
  let minted = 0
  let sent = 0
  /* Ids the scoped runner took for the command being sent, handed out again to the old runner. */
  const again: string[] = []
  /* The ids the last command sent took: what the API's log records beside it. */
  let lastIds: readonly string[] = []
  const db = createDb({
    seed: () => world(options.shared === true),
  })
  /* Subjects and versions, as the API keeps them: only for the suite that reads by subject. */
  const subjectLog = options.subjects === true ? createSubjectLog(subjectEpoch) : undefined
  const backend = createMockBackend({
    db,
    now: () => new Date(clock),
    newId: () => again.shift() ?? `minted-${String(++minted)}`,
    simulatedChecks: options.simulatedChecks === true,
    open,
    /* As the API: the code is minted here, never the one sent (C27.16). */
    mintsCodes: true,
    ...(subjectLog === undefined ? {} : { subjectLog }),
  })

  /** Every table, as text: what "wrote nothing" compares. */
  function snapshot(): string {
    return JSON.stringify(resourceNames.map((name) => [name, db.rows(name)]))
  }

  function nextCommandId(): string {
    return `command-${String(++sent)}`
  }

  /**
   * Every command runs through both runners (C22.8 part 2, step 5): first the
   * scoped one, over a copy holding only what it asked for, with its
   * declaration enforced; then the old one, over the whole store, given the
   * ids the scoped one took. Both must answer the same and leave the same
   * rows, tombstones and command ids; only the old one's writes are kept.
   */
  function send(
    name: CommandName,
    input: object,
    as: Person | null,
    commandId: string = nextCommandId(),
  ): ApiResponse {
    const body = { commandId, input }
    const actorId = as === null ? null : people[as]
    const scoped = runScopedSync(
      {
        name,
        body,
        actorId,
        at: new Date(clock),
        mint: () => `minted-${String(++minted)}`,
        simulatedChecks: options.simulatedChecks === true,
        open,
        mintsCodes: true,
      },
      new ScopedCopy(),
      memoryAnswers(db),
    )
    const before = stateOf(db)
    const processedBefore = db.wasProcessed(commandId)
    again.push(...scoped.minted)
    lastIds = [...scoped.minted]
    const response = backend.execute(name, body, actorId)
    expect(again, `${name}: the old runner took fewer ids than the scoped one`).toEqual([])
    expect(scoped.response, `${name}: the scoped runner answered otherwise`).toEqual(response)
    const after = stateOf(db)
    const changed = new Map<string, string | undefined>()
    for (const [key, value] of after) if (before.get(key) !== value) changed.set(key, value)
    for (const key of before.keys()) if (!after.has(key)) changed.set(key, undefined)
    const wrote =
      response.status === 204
        ? afterPass(before, scoped.pass)
        : new Map<string, string | undefined>()
    for (const [key, value] of wrote) if (before.get(key) === value) wrote.delete(key)
    expect(
      [...wrote].sort(([a], [b]) => (a < b ? -1 : 1)),
      `${name}: the scoped runner wrote other rows`,
    ).toEqual([...changed].sort(([a], [b]) => (a < b ? -1 : 1)))
    expect(
      response.status === 204 ? scoped.pass.processed.has(commandId) : false,
      `${name}: the scoped runner kept the command id otherwise`,
    ).toBe(db.wasProcessed(commandId) && !processedBefore)
    return response
  }

  /** Send and expect it done. */
  function ok(name: CommandName, input: object, as: Person | null, commandId?: string): void {
    const response = send(name, input, as, commandId)
    expect(response, `${name} as ${String(as)}`).toEqual({ status: 204 })
  }

  /**
   * Send and expect it refused with `code`, having written nothing, and its
   * command id not spent: sent again once allowed, it must still run. With
   * `reason`, the reason it names too (C30.8), its kind from the table.
   */
  function refused(
    name: CommandName,
    input: object,
    as: Person | null,
    code: string,
    reason?: Reason,
  ): void {
    const before = snapshot()
    const commandId = nextCommandId()
    const response = send(name, input, as, commandId)
    const error = 'body' in response && 'error' in response.body ? response.body.error : undefined
    const answer: Refusal = {
      status: response.status,
      code: error?.code ?? '',
      reason: error?.reason,
    }
    expect(answer, `${name} as ${String(as)}`).toMatchObject({
      code,
      ...(reason === undefined ? {} : { reason: reasonOnWire(reason) }),
    })
    expect(snapshot(), `${name} as ${String(as)} wrote something`).toBe(before)
    expect(wasApplied(db, as === null ? null : people[as], commandId)).toBe(false)
  }

  /**
   * Send a command again from the log, as a restore's replay does (`store.ts`,
   * `rowsWrite`): at the clock, the ids the log recorded handed out by
   * position, under the rules a replay runs with (`mintsCodesFor`). Both
   * runners must answer alike. Returns the answer and how many ids it asked
   * for: another number than the log has is the API's `idMismatch`, which
   * stops the replay.
   */
  function replay(
    name: CommandName,
    input: object,
    as: Person | null,
    logged: readonly string[],
    commandId: string = nextCommandId(),
  ): { response: ApiResponse; ids: number } {
    const body = { commandId, input }
    const actorId = as === null ? null : people[as]
    let unlogged = 0
    const scoped = runScopedSync(
      {
        name,
        body,
        actorId,
        at: new Date(clock),
        minted: logged,
        mint: () => `unlogged-${String(++unlogged)}`,
        simulatedChecks: options.simulatedChecks === true,
        mintsCodes: mintsCodesFor(logged),
      },
      new ScopedCopy(),
      memoryAnswers(db),
    )
    let taken = 0
    const replayer = createMockBackend({
      db,
      now: () => new Date(clock),
      newId: () => logged[taken++] ?? `unlogged-${String(taken)}`,
      simulatedChecks: options.simulatedChecks === true,
      mintsCodes: mintsCodesFor(logged),
    })
    const response = replayer.execute(name, body, actorId)
    expect(scoped.response, `${name}: the scoped runner replayed otherwise`).toEqual(response)
    expect(scoped.minted.length, `${name}: the runners asked for other ids`).toBe(taken)
    return { response, ids: taken }
  }

  function query(name: QueryName, input: object, as: Person | null) {
    return backend.query(name, input, as === null ? null : people[as])
  }

  return {
    db,
    /** The versions and change log, where the world keeps subjects. */
    subjectLog,
    /** The handlers behind the paths that are not commands (uploads). */
    backend,
    send,
    ok,
    refused,
    replay,
    /** The ids the last command sent took, as the API's log records them. */
    idsTaken: () => lastIds,
    query,
    snapshot,
    /** Move the clock to an instant. */
    at(instant: string) {
      clock = Date.parse(instant)
    },
    now: () => new Date(clock),
    ledger: () => db.rows('ledger'),
    /** Their Player in the main group (the fold kept its id). */
    player: (who: Person) => db.get('players', people[who]),
    /** Their Person: who they are, the same in every group. */
    person: (who: Person) => db.get('people', people[who]),
    /** A new code for them, as the API mints it (the one sent is ignored): the code they now hold. */
    newCode(who: Person): PlayerCode {
      ok('setPersonCode', { code: 'ZZZZ2345' }, who)
      const code = db.get('people', people[who])?.code
      if (code === undefined) throw new Error(`${who} holds no code`)
      return code
    },
  }
}

export type Harness = ReturnType<typeof harness>

/**
 * Run `act`, then check the ledger only grew: every row there before is still
 * there, exactly as it was (architecture.md section 5: money rows are never
 * edited). Returns the rows `act` added.
 */
export function appendsOnly(world: Harness, act: () => void) {
  const before = new Map(world.ledger().map((row) => [row.id, JSON.stringify(row)]))
  act()
  const after = world.ledger()
  for (const [id, row] of before) {
    expect(JSON.stringify(after.find((entry) => entry.id === id)), `ledger row ${id} changed`).toBe(
      row,
    )
  }
  return after.filter((row) => !before.has(row.id))
}
