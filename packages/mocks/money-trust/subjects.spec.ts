import { readsOf, readsValue } from '@repo/domain/wire'
import {
  AttachmentId,
  Attendance,
  CompetitionId,
  GroupId,
  Instant,
  MatchEvent,
  OpenCall,
  PlayerCode,
  Player,
  PlayerId,
  Poll,
  Ruling,
  bestOf,
  fixtureKey,
  historyFilterOf,
  idMax,
  MatchId,
  StageId,
  TeamId,
  bestShown,
  competitionPollAsRead,
  pollAsRead,
  pollClosesAt,
  pollWinner,
  type Voices,
  personAsRead,
  playerAsRead,
  shownAsSent,
  shownPlayer,
  tallyVotes,
  SessionId,
  callsHead,
  channelsOfSubject,
  cupsHead,
  placementOf,
  publicHead,
  publicResources,
  publicRows,
  subjectKey,
  planOf,
  presetFor,
  rowKey,
  teamChanges,
  trialCompetition,
  type Competition,
  type StageNames,
  type SubjectLookup,
  queries,
  type QueryName,
  type ResourceName,
  type Row,
  type SubjectAnswer,
  type SubjectsAnswer,
} from '@repo/domain'
import { describe, expect, it } from 'vitest'
import {
  answerQueryBySubject,
  contentTagged,
  type TaggedQueryResponse,
} from '@repo/rules/query-subjects'
import { mockSubjectReader, mockSubjectSource, type SubjectLog } from '@repo/rules/subjects'
import { createSeed } from '../src/seed'
import { seedIds } from '../src/ids'
import { visibleRows } from '@repo/rules/deletions'
import { closeReads, duePollIds, dueVoteIds } from '@repo/rules/poll-close'
import { startOrganizerLogs, voicesOfGroupAt } from '@repo/rules/organizers'
import { rowsDb } from '@repo/rules/rows-db'
import { pollWithBallots } from '@repo/rules/ballots'
import { readerOf } from '@repo/rules/standing'
import { createMockBackend, type OpenAreas } from '@repo/rules/backend'
import { harness, ids, people, start, subjectEpoch, type Harness, type Person } from './fixture'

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

const stageNames: StageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata-mata',
  playoff: 'Play-off',
  final: 'Final',
  swiss: 'Suico',
  doubleElimination: 'Dupla',
}

function payment(entryId: string, from: string, amount: number) {
  return { entryId, groupId: ids.group, from, to: 'pot', amount, method: 'cash' }
}

/** The outsider answered "in" for the day being played, and a poll is open on it. */
function playing(world: Harness, hire?: { role: 'outfield' | 'goalkeeper'; pays?: number }) {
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
  world.db.put(
    'polls',
    Poll.parse({
      id: 'poll-live',
      sessionId: ids.live,
      kind: 'bestGoal',
      status: 'open',
      votes: [{ voterId: people.member, choiceId: people.admin }],
    }),
  )
  world.db.put('nextMatches', { sessionId: SessionId.parse(ids.live) })
  if (hire === undefined) return
  world.db.put(
    'openCalls',
    OpenCall.parse({
      id: `call-${hire.role}`,
      groupId: ids.group,
      policy: { kind: 'open' },
      status: 'filled',
      openedAt: '2026-12-09T12:00:00.000Z',
      spots: 1,
      kind: 'session',
      sessionId: ids.live,
      role: hire.role,
      ...(hire.pays === undefined ? {} : { pays: hire.pays }),
      applications: [
        { playerId: people.outsider, status: 'accepted', at: '2026-12-09T12:30:00.000Z' },
      ],
    }),
  )
}

describe('opening a subject', () => {
  it('opens a group to its members and nobody else, as if it were not there', async () => {
    const world = harness({ subjects: true, shared: true })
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

  it('opens a day to an outsider hired to play it, its polls too, with no money or media of the group', async () => {
    const world = harness({ subjects: true, shared: true })
    playing(world, { role: 'outfield' })
    const played = await whole(world, 'outsider', day)
    expect(played.rows.sessions?.map((row) => (row as { courtCost: number }).courtCost)).toEqual([
      0,
    ])
    expect(played.rows.ledger).toBeUndefined()
    expect(played.rows.media).toBeUndefined()
    expect(played.rows.teamDrafts).toBeUndefined()
    /* The day's polls are theirs to read and vote in (the owner, 2026-12-11). */
    expect(keysOf('polls', played.rows.polls)).toEqual(['poll-live'])
    /* Who plays next, as the list tells him (C27.8). */
    expect(keysOf('nextMatches', played.rows.nextMatches)).toEqual([ids.live])
    const member = await whole(world, 'member', day)
    expect(member.rows.sessions?.map((row) => (row as { courtCost: number }).courtCost)).toEqual([
      12000,
    ])
    /* Another outsider, who does not play it, is told nothing of it. */
    const other = await read(world, 'otherAdmin', [{ key: day }])
    expect(other.subjects).toEqual([{ kind: 'missing', key: day }])
  })

  it('opens no day to an answer alone, nor to a keeper hired for his job alone, until the group opens it', async () => {
    const answered = harness({ subjects: true, shared: true })
    playing(answered)
    expect((await read(answered, 'outsider', [{ key: day }])).subjects).toEqual([
      { kind: 'missing', key: day },
    ])
    const world = harness({ subjects: true, shared: true })
    playing(world, { role: 'goalkeeper', pays: 5000 })
    /* The switch off (the default): his job alone, by query; the day is not there for him. */
    expect((await read(world, 'outsider', [{ key: day }])).subjects).toEqual([
      { kind: 'missing', key: day },
    ])
    world.ok('setKeeperView', { groupId: ids.group, keeperView: 'day' }, 'admin')
    const opened = await whole(world, 'outsider', day)
    expect(keysOf('polls', opened.rows.polls)).toEqual(['poll-live'])
    expect(opened.rows.ledger).toBeUndefined()
    world.ok('setKeeperView', { groupId: ids.group, keeperView: 'job' }, 'admin')
    expect((await read(world, 'outsider', [{ key: day }])).subjects).toEqual([
      { kind: 'missing', key: day },
    ])
  })

  it("answers someone's own subject to them alone", async () => {
    const world = harness({ subjects: true, shared: true })
    expect((await whole(world, 'teen', `me:${people.teen}`)).rows.players).toBeDefined()
    const other = await read(world, 'member', [{ key: `me:${people.teen}` }])
    expect(other.subjects).toEqual([{ kind: 'missing', key: `me:${people.teen}` }])
  })
})

describe('what travels', () => {
  it("keeps a minor's date for themself and takes it off for everyone else", async () => {
    const world = harness({ subjects: true, shared: true })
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

  it('tells who uploaded a photo to the uploader alone (C30.17)', async () => {
    const world = harness({ subjects: true, shared: true })
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).buffer
    const uploaded = await world.backend.uploadPhoto(
      { id: 'ph-guest', playerId: people.guest, contentType: 'image/jpeg', bytes },
      people.admin,
    )
    expect(uploaded).toEqual({ status: 204 })
    world.ok('updatePlayer', { playerId: people.guest, photo: 'ph-guest' }, 'admin')
    /* Stored as the uploader's Person, which the server keeps. */
    expect(world.db.get('photos', 'ph-guest')?.uploadedBy).toBe(people.admin)
    function photoOf(answer: SubjectsAnswer) {
      const rows = [
        ...answer.subjects.flatMap((one) => (one.kind === 'whole' ? (one.rows.photos ?? []) : [])),
        ...(answer.named.photos ?? []),
      ]
      return rows.find((row) => rowKey('photos', row as never) === 'ph-guest')
    }
    expect(photoOf(await read(world, 'admin', [{ key: core }]))).toMatchObject({
      uploadedBy: people.admin,
    })
    for (const as of ['member', 'guest', 'monthly'] as const) {
      const seen = photoOf(await read(world, as, [{ key: core }]))
      expect(seen, as).toMatchObject({ id: 'ph-guest', uploadedBy: people.guest })
    }
    /* Someone of another group reads no photo of ours, and no one's Person through one. */
    const other = await read(world, 'otherAdmin', [{ key: `core:${ids.otherGroup}` }])
    expect(JSON.stringify(other)).not.toContain(`"uploadedBy":"${people.admin}"`)
  })

  it('shows a Player the same made on the device from what a subject sends as made before the cut (C27.17)', () => {
    const world = harness({ subjects: true, shared: true })
    const at = Instant.parse(world.now().toISOString())
    /* What the row upgrade moved to the Person: the group's view of a linked Player defaults to it. */
    const teen = world.db.get('people', people.teen)
    if (teen === undefined) throw new Error('fixture: no teen Person')
    world.db.put('people', { ...teen, nickname: 'Guizinho', position: 'striker', foot: 'left' })
    const linked = world.db.rows('players').filter((row) => row.personId !== undefined)
    expect(linked.length).toBeGreaterThan(4)
    for (const as of [
      'admin',
      'member',
      'monthly',
      'hired',
      'guest',
      'teen',
      'outsider',
      'otherAdmin',
    ] as const) {
      const reader = mockSubjectReader(world.db, people[as], at).rules
      for (const player of linked) {
        const person = world.db.get('people', player.personId ?? '')
        if (person === undefined) continue
        /* The device: the Player and the Person each as the reader is sent them, then shown. */
        const onDevice = shownAsSent(
          playerAsRead(reader, player, at),
          personAsRead(reader, person, at),
        )
        /* The lists: shown from the store, then cut for the reader. */
        expect(onDevice, `${as} reads ${player.id}`).toEqual(
          playerAsRead(reader, shownPlayer(player, person), at),
        )
      }
    }
    /* What the group calls the teen reaches its members, and nothing of who he is more than before. */
    const teenPlayer = linked.find((row) => row.personId === people.teen)
    const teenPerson = world.db.get('people', people.teen)
    if (teenPlayer === undefined || teenPerson === undefined) throw new Error('fixture: no teen')
    const member = mockSubjectReader(world.db, people.member, at).rules
    const seen = shownAsSent(
      playerAsRead(member, teenPlayer, at),
      personAsRead(member, teenPerson, at),
    )
    expect(seen).toMatchObject({ nickname: 'Guizinho', position: 'striker', foot: 'left' })
    expect(seen).not.toHaveProperty('adultFrom')
  })

  it('travels a Person by the read rules: their code to them alone, a contact to its audience', async () => {
    const world = harness({ subjects: true, shared: true })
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

  it('travels a birth date as its year and month to a group-mate, whole to its person (C29.3)', async () => {
    const world = harness({ subjects: true, shared: true })
    const stored = world.db.get('people', people.member)
    if (stored === undefined) throw new Error('fixture: no member Person')
    world.db.put('people', { ...stored, birthDate: '1990-03-01' })
    const own = (await whole(world, 'member', `me:${people.member}`)).rows.people ?? []
    expect(own[0]).toMatchObject({ birthDate: '1990-03-01' })
    const named = (await read(world, 'admin', [{ key: core }])).named.people ?? []
    const member = named.find((row) => rowKey('people', row as never) === people.member)
    expect(member).toMatchObject({ birthDate: '1990-03' })
  })

  it('shows the caixa as its visibility says: everything to organizers, the rest their own and the spending', async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok('registerPayment', payment('pay-member', people.member, 2400), 'admin')
    world.ok('registerPayment', payment('pay-drop-in', people.dropIn, 2500), 'admin')
    const admin = keysOf('ledger', (await whole(world, 'admin', history)).rows.ledger)
    expect(admin).toEqual(expect.arrayContaining(['pay-drop-in', 'pay-member']))
    const member = keysOf('ledger', (await whole(world, 'member', history)).rows.ledger)
    expect(member).toContain('pay-member')
    expect(member).not.toContain('pay-drop-in')
  })

  it("sends the opening with the pot's cash: to who sees spending, never to who sees their own only", async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'recordOpening',
      { entryId: 'open', groupId: ids.group, amount: 34000, date: '2026-12-01' },
      'admin',
    )
    world.ok('reverseEntry', { entryId: 'rev-open', targetId: 'open' }, 'admin')
    /* The new one carries a receipt (the old spreadsheet, a bank balance): it travels with it. */
    world.db.put('attachments', {
      id: AttachmentId.parse('open-receipt'),
      groupId: GroupId.parse(ids.group),
      name: 'saldo.jpg',
      contentType: 'image/jpeg',
      size: 1000,
      uploadedBy: PlayerId.parse(people.admin),
      at: Instant.parse(start),
    })
    const recorded = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'recordOpening',
            commandId: 'c-open-2',
            input: {
              entryId: 'open-2',
              groupId: ids.group,
              amount: 34000,
              date: '2026-12-01',
              note: 'Saldo da planilha',
              attachments: ['open-receipt'],
            },
          },
        ],
      },
      people.admin,
    )
    if (recorded.status !== 200) throw new Error(JSON.stringify(recorded.body))
    const [outcome] = recorded.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error('not applied')
    const wrote = outcome.wrote.find((entry) => entry.subject === history)
    expect(keysOf('ledger', wrote?.changed.ledger)).toEqual(['open-2'])
    expect(keysOf('attachments', wrote?.changed.attachments)).toEqual(['open-receipt'])
    const memberRead = (await whole(world, 'member', history)).rows
    expect(keysOf('ledger', memberRead.ledger)).toEqual(
      expect.arrayContaining(['open', 'rev-open', 'open-2']),
    )
    expect(keysOf('attachments', memberRead.attachments)).toContain('open-receipt')
    const guestRead = (await whole(world, 'guest', history)).rows
    const guest = keysOf('ledger', guestRead.ledger)
    expect(guest).not.toContain('open')
    expect(guest).not.toContain('rev-open')
    expect(guest).not.toContain('open-2')
    expect(keysOf('attachments', guestRead.attachments)).not.toContain('open-receipt')
    /* The opening is recorded as the organizer's Player in the group. */
    expect(world.db.get('ledger', 'open-2')).toMatchObject({ recordedBy: people.admin })
  })

  it('sends a receipt where what names it goes, and to its uploader (C27.5)', async () => {
    const world = harness({ subjects: true, shared: true })
    /* A receipt is uploaded before the entry or claim that names it. */
    function upload(id: string, by: string) {
      world.db.put('attachments', {
        id: AttachmentId.parse(id),
        groupId: GroupId.parse(ids.group),
        name: 'comprovante.jpg',
        contentType: 'image/jpeg',
        size: 1000,
        uploadedBy: PlayerId.parse(by),
        at: Instant.parse(start),
      })
    }
    upload('side-receipt', people.hired)
    upload('court-receipt', people.admin)
    upload('pix', people.member)
    upload('loose', people.monthly)
    const before = await whole(world, 'member', history)
    function spent(entryId: string, paidBy: string, among: string[], attachments: string[]) {
      return {
        entryId,
        groupId: ids.group,
        category: 'referee',
        amount: 6000,
        paidBy,
        date: '2026-12-10',
        split: { method: 'equal', among },
        attachments,
      }
    }
    /* Two players split a referee, the pot not in it; the pot pays the court; the member says he paid. */
    const recorded = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'recordExpense',
            commandId: 'c-side',
            input: spent('side', people.monthly, [people.monthly, people.dropIn], ['side-receipt']),
          },
        ],
      },
      people.admin,
    )
    world.ok('recordExpense', spent('court', 'pot', ['pot'], ['court-receipt']), 'admin')
    world.ok(
      'claimPayment',
      { claimId: 'claim', groupId: ids.group, amount: 2500, method: 'pix', attachments: ['pix'] },
      'member',
    )
    async function sent(as: Person): Promise<string[]> {
      return keysOf('attachments', (await whole(world, as, history)).rows.attachments)
    }
    async function paged(as: Person): Promise<string[]> {
      const answer = await world.backend.historyPage(
        'attachments',
        { subject: history, before: null, limit: 50, params: new URLSearchParams() },
        people[as],
      )
      return answer.status === 200 ? keysOf('attachments', answer.body.rows).sort() : []
    }
    async function since(as: Person, from: typeof before): Promise<string[]> {
      const [answer] = (
        await read(world, as, [{ key: history, since: from.version, access: from.access }])
      ).subjects
      return answer?.kind === 'since' ? keysOf('attachments', answer.changed.attachments) : []
    }
    /* The default, `spending`: the member is sent the court's receipt and his own, never the split's. */
    for (const each of [sent, paged]) {
      expect(await each('member')).toEqual(['court-receipt', 'pix'])
    }
    /* "Since" an hour before the entries, which moved no receipt: they travel with them. */
    expect(await since('member', before)).toEqual(['court-receipt', 'pix'])
    expect(await since('monthly', await whole(world, 'monthly', history))).toEqual([])
    for (const as of ['hired', 'monthly', 'dropIn', 'admin'] as const) {
      expect(await sent(as), as).toContain('side-receipt')
      expect(await paged(as), as).toContain('side-receipt')
    }
    /* The claim's receipt: its claimant and who manages the caixa. A lone upload: its uploader. */
    expect(await sent('admin')).toContain('pix')
    expect(await sent('monthly')).not.toContain('pix')
    expect(await sent('monthly')).toContain('loose')
    expect(await sent('admin')).not.toContain('loose')
    /* What the organizer's command wrote carries the receipt it names, though he did not upload it. */
    if (recorded.status !== 200) throw new Error(JSON.stringify(recorded.body))
    const [outcome] = recorded.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error('not applied')
    const wrote = outcome.wrote.find((entry) => entry.subject === history)
    expect(keysOf('attachments', wrote?.changed.attachments)).toEqual(['side-receipt'])
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'own' } },
      'admin',
    )
    expect(await sent('member')).toEqual(['pix'])
    expect(await paged('member')).toEqual(['pix'])
    expect(await sent('dropIn')).toEqual(['side-receipt'])
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'everything' } },
      'admin',
    )
    expect(await sent('member')).toEqual(['court-receipt', 'pix', 'side-receipt'])
    /* Seeing everyone's entries is not reading another's claim. */
    expect(await sent('monthly')).toEqual(['court-receipt', 'loose', 'side-receipt'])
  })

  it("sends an expense between players to them and the organizers, never to who sees only the pot's spending (C27.4)", async () => {
    const world = harness({ subjects: true, shared: true })
    const before = await whole(world, 'member', history)
    function spent(entryId: string, paidBy: string, among: string[]) {
      return {
        entryId,
        groupId: ids.group,
        category: 'referee',
        amount: 6000,
        paidBy,
        date: '2026-12-10',
        split: { method: 'equal', among },
      }
    }
    /* Two players split a referee between them, the pot not in it; and the pot pays the court. */
    world.ok(
      'recordExpense',
      spent('side', people.monthly, [people.monthly, people.dropIn]),
      'admin',
    )
    world.ok('recordExpense', spent('court', 'pot', ['pot']), 'admin')
    async function sent(as: Person): Promise<string[]> {
      return keysOf('ledger', (await whole(world, as, history)).rows.ledger)
    }
    async function paged(as: Person): Promise<string[]> {
      const answer = await world.backend.historyPage(
        'ledger',
        { subject: history, before: null, limit: 50, params: new URLSearchParams() },
        people[as],
      )
      return answer.status === 200 ? keysOf('ledger', answer.body.rows) : []
    }
    /* The default, `spending`: the member sees where the pot's money went, nothing between others. */
    expect(await sent('member')).toContain('court')
    expect(await sent('member')).not.toContain('side')
    const [since] = (
      await read(world, 'member', [{ key: history, since: before.version, access: before.access }])
    ).subjects
    expect(since?.kind).toBe('since')
    const moved = since?.kind === 'since' ? keysOf('ledger', since.changed.ledger) : []
    expect(moved).toContain('court')
    expect(moved).not.toContain('side')
    expect(await paged('member')).toContain('court')
    expect(await paged('member')).not.toContain('side')
    for (const as of ['monthly', 'dropIn', 'admin'] as const) {
      expect(await sent(as), as).toContain('side')
      expect(await paged(as), as).toContain('side')
    }
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'everything' } },
      'admin',
    )
    expect(await sent('member')).toContain('side')
    expect(await paged('member')).toContain('side')
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'own' } },
      'admin',
    )
    expect(await sent('member')).not.toContain('side')
    expect(await sent('member')).not.toContain('court')
    expect(await sent('dropIn')).toContain('side')
    expect(await sent('dropIn')).not.toContain('court')
  })

  it('sends ties to organizers only, and the key of a tie gone to nobody else', async () => {
    const world = harness({ subjects: true, shared: true })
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

describe('a league beside the championships that name it', () => {
  it("carries a league beside its championship's subject, and with its championships to the group's members only", async () => {
    const world = harness({ subjects: true, shared: true })
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-league',
        name: 'Copa da Liga',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({ teamId: `league-${letter}`, name: letter })),
      },
      'admin',
    )
    world.ok(
      'createSeries',
      { seriesId: 'liga-1', name: 'Liga da Quinta', movement: 1, divisions: ['cup-league'] },
      'admin',
    )
    /* The championship's own subject names its league: the league comes beside it. */
    const beside = (await read(world, 'member', [{ key: 'cup:cup-league' }])).named.series
    expect(keysOf('series', beside)).toEqual(['liga-1'])
    expect(beside?.[0]).toMatchObject({ name: 'Liga da Quinta', groupId: ids.group })
    /* Asked with the core, which holds it, it travels once, there. */
    const withCore = await read(world, 'member', [{ key: 'cup:cup-league' }, { key: core }])
    expect(keysOf('series', withCore.named.series)).toEqual([])
    /* The league's page: the league and its championships, to members of any role. */
    for (const as of ['admin', 'member', 'guest'] as const) {
      expect(world.query('seriesCompetitions', { seriesId: 'liga-1' }, as), as).toMatchObject({
        status: 200,
        body: {
          result: {
            series: { id: 'liga-1', name: 'Liga da Quinta' },
            competitions: [{ id: 'cup-league' }],
          },
        },
      })
    }
    /* Anyone else is told it is not there; signed out, to sign in. */
    for (const as of ['outsider', 'otherAdmin'] as const) {
      expect(world.query('seriesCompetitions', { seriesId: 'liga-1' }, as), as).toMatchObject({
        status: 404,
      })
    }
    expect(world.query('seriesCompetitions', { seriesId: 'liga-1' }, null)).toMatchObject({
      status: 401,
    })
  })
})

describe("a championship game's history pages, with the ids the app mints (C27.20)", () => {
  it("pages a game's media and reviews by its id, as long as a UUID-made id runs", async () => {
    const world = harness({ subjects: true })
    const fit = presetFor('league', 4, stageNames)
    if (!fit.fits) throw new Error('A league of four does not fit')
    /* The fixture's short ids hid it: the app's ids are UUIDs, and a game's id holds three. */
    const competitionId = '27455656-58d6-4c23-af1e-3cccf441522a'
    const teamIds = [
      '06d4477a-506d-4998-acbe-8f6cace0f1db',
      '5fb95d5e-2c61-4c8c-98d7-8d3f56ed8e3d',
      'b9a89e0c-9206-45d3-8fc8-f22030f6b321',
      'e7515e4c-b73c-4035-84c7-46c854542e71',
    ]
    world.ok(
      'createCompetition',
      {
        competitionId,
        name: 'Copa do Dono',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: teamIds.map((teamId, index) => ({ teamId, name: `Time ${String(index + 1)}` })),
      },
      'admin',
    )
    const game = world.db
      .rows('matches')
      .find(
        (row) => row.context.kind === 'competition' && row.context.competitionId === competitionId,
      )
    if (game === undefined) throw new Error('The league made no game')
    expect(game.id.length).toBeGreaterThan(100)
    for (const resource of ['media', 'reviews'] as const) {
      for (const as of ['admin', 'member'] as const) {
        const answer = await world.backend.historyPage(
          resource,
          {
            subject: history,
            before: null,
            limit: 50,
            params: new URLSearchParams({ match: game.id }),
          },
          people[as],
        )
        expect(answer.status, `${resource} as ${as}`).toBe(200)
      }
    }
  })
})

describe('how long an id may be (C27.20)', () => {
  it("fits the longest id the domain builds, with the app's UUIDs, under idMax", () => {
    function uuid(n: number): string {
      return `${String(n).repeat(8)}-1111-4111-8111-${'1'.repeat(12)}`
    }
    /* Every part a fixture may carry, each at its longest. */
    const fixture = fixtureKey({
      stageId: StageId.parse('s'.repeat(40)),
      round: 99,
      group: 99,
      pairOfGroups: 99,
      leg: 2,
      pair: [TeamId.parse(uuid(1)), TeamId.parse(uuid(2))],
      bracket: 'upper',
    })
    /* The game (`<championship>.<fixture>`, a replay suffix) and one of its events (`<game>~<seq>`). */
    const game = MatchId.parse(`${uuid(3)}.${fixture}~99`)
    const event = `${game}~99999`
    expect(game.length).toBeGreaterThan(100)
    expect(event.length).toBeLessThanOrEqual(idMax)
  })

  it('still refuses a filter that is no id: empty, twice, or longer than any id', async () => {
    const world = harness({ subjects: true })
    for (const params of [
      new URLSearchParams({ match: 'x'.repeat(idMax + 1) }),
      new URLSearchParams({ match: '' }),
      new URLSearchParams([
        ['match', 'a'],
        ['match', 'b'],
      ]),
      new URLSearchParams({ player: 'x'.repeat(idMax + 1) }),
    ]) {
      const answer = await world.backend.historyPage(
        'media',
        { subject: history, before: null, limit: 50, params },
        people.admin,
      )
      expect(answer.status, params.toString().slice(0, 40)).toBe(400)
    }
  })

  it("keeps a championship of production's shape in the seed, every game id one a filter takes", () => {
    /* What `pnpm dev`, a preview's seed and the rehearsal walk (C27.20). */
    const games = createSeed(new Date('2026-12-14T12:00:00Z')).matches.filter(
      (row) => row.context.kind === 'competition' && row.context.competitionId === seedIds.worldCup,
    )
    expect(games.some((game) => game.id.length > 100)).toBe(true)
    for (const game of games) {
      expect(historyFilterOf('media', new URLSearchParams({ match: game.id })), game.id).toEqual({
        match: game.id,
      })
    }
  })
})

describe('a group beside the subjects that name it', () => {
  it("carries a person's own groups whole beside their own subject, and a group that invites them as its face", async () => {
    const world = harness({ subjects: true, shared: true })
    const stored = world.db.get('groups', ids.group)
    if (stored === undefined) throw new Error('fixture: no group')
    async function groupsBeside(as: Person) {
      return (await read(world, as, [{ key: `me:${people[as]}` }])).named.groups ?? []
    }
    /* A member: their group as the core gives it to them, usual days and fees with it. */
    expect(await groupsBeside('member')).toContainEqual(stored)
    /* Someone in no group of ours: nothing of it. */
    expect(keysOf('groups', await groupsBeside('outsider'))).not.toContain(ids.group)
    const code = world.newCode('outsider')
    world.ok(
      'inviteToGroup',
      {
        invitationId: 'inv-face',
        groupId: ids.group,
        playerId: people.outsider,
        membershipId: 'm-inv-face',
        code,
      },
      'admin',
    )
    /* Invited, not in: the face and the clock to answer by, never its days, fees or ledger. */
    const [face] = (await groupsBeside('outsider')).filter(
      (row) => rowKey('groups', row as never) === ids.group,
    )
    expect(face).toMatchObject({ id: ids.group, name: stored.name, monthlyFee: 0, dropInFee: 0 })
    expect(face).not.toHaveProperty('slots')
    /* The other group's organizer, in no way named to it: nothing of it either. */
    expect(keysOf('groups', await groupsBeside('otherAdmin'))).not.toContain(ids.group)
  })

  it("tells a group's edit in its core, which the device holds beside `me`, not in `me`", async () => {
    const world = harness({ subjects: true, shared: true })
    const mine = await whole(world, 'member', `me:${people.member}`)
    const theirs = await whole(world, 'member', core)
    world.ok('setGroupIdentity', { groupId: ids.group, name: 'Quinta Renomeada' }, 'admin')
    const answer = await read(world, 'member', [
      { key: `me:${people.member}`, since: mine.version, access: mine.access },
      { key: core, since: theirs.version, access: theirs.access },
    ])
    const [me, group] = answer.subjects
    expect(me?.kind).toBe('since')
    expect(group?.kind).toBe('since')
    const told = group?.kind === 'since' ? (group.changed.groups ?? []) : []
    expect(told).toContainEqual(
      expect.objectContaining({ id: ids.group, name: 'Quinta Renomeada' }),
    )
    /* `me` moves for none of it: a group's row is logged in its core alone (useGroups holds both). */
    expect(me?.kind === 'since' ? me.version : undefined).toBe(mine.version)
  })
})

describe('an invitation to someone found by their code (C27.16)', () => {
  it("sends the invitation and the invitee's card to who runs the roster, to the invitee their own, to a member neither", async () => {
    const world = harness({ subjects: true })
    const code = world.newCode('outsider')
    const sent = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'inviteToGroup',
            commandId: 'c-inv-code',
            input: {
              invitationId: 'inv-code',
              groupId: ids.group,
              playerId: people.outsider,
              membershipId: 'm-inv-code',
              code,
            },
          },
        ],
      },
      people.admin,
    )
    if (sent.status !== 200) throw new Error(JSON.stringify(sent.body))
    const [outcome] = sent.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error('not applied')
    /* What the organizer's own command wrote names the invitee too: no read needed to show who waits. */
    const wrote = outcome.wrote.find((entry) => entry.subject === core)
    expect(keysOf('groupInvitations', wrote?.changed.groupInvitations)).toEqual(['inv-code'])
    expect(wrote?.named?.people).toEqual([
      { id: people.outsider, firstName: 'Hugo', ageBand: 'withheld', identityVerified: false },
    ])
    /* The organizer: the invitation, and who it waits on as a card (names and face only). */
    const asAdmin = await read(world, 'admin', [{ key: core }])
    const [adminCore] = asAdmin.subjects
    expect(
      adminCore?.kind === 'whole'
        ? keysOf('groupInvitations', adminCore.rows.groupInvitations)
        : [],
    ).toContain('inv-code')
    const card = (asAdmin.named.people ?? []).find(
      (row) => rowKey('people', row as never) === people.outsider,
    )
    expect(card).toEqual({
      id: people.outsider,
      firstName: 'Hugo',
      ageBand: 'withheld',
      identityVerified: false,
    })
    expect(card).not.toHaveProperty('code')
    /* A plain member: neither the invitation nor the card. */
    const asMember = await read(world, 'member', [{ key: core }])
    const [memberCore] = asMember.subjects
    expect(
      memberCore?.kind === 'whole'
        ? keysOf('groupInvitations', memberCore.rows.groupInvitations)
        : [],
    ).toEqual([])
    expect(keysOf('people', asMember.named.people)).not.toContain(people.outsider)
    /* The invitee: their own invitation and the group's face, not its days or fees. */
    const asInvitee = await read(world, 'outsider', [{ key: `me:${people.outsider}` }])
    const [me] = asInvitee.subjects
    expect(
      me?.kind === 'whole' ? keysOf('groupInvitations', me.rows.groupInvitations) : [],
    ).toEqual(['inv-code'])
    const face = (asInvitee.named.groups ?? []).find(
      (row) => rowKey('groups', row as never) === ids.group,
    )
    expect(face).toMatchObject({ id: ids.group, monthlyFee: 0, dropInFee: 0 })
    expect(face).not.toHaveProperty('slots')
    /* Once answered, the card no longer travels with the core. */
    world.ok('answerGroupInvitation', { invitationId: 'inv-code', accept: false }, 'outsider')
    const after = await read(world, 'admin', [{ key: core }])
    expect(keysOf('people', after.named.people)).not.toContain(people.outsider)
  })
})

describe('since', () => {
  it('brings what a device holds to what reading it whole answers, for every reader', async () => {
    const world = harness({ subjects: true, shared: true })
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

  /*
   * Asking to be erased hides the person from the devices already holding
   * the group, not only from a fresh read; a cancel brings them back the
   * same way (C27.14).
   */
  it('takes an erasure request and its cancel to every device that holds the groups', async () => {
    const world = harness({ subjects: true, shared: true })
    const readers = ['admin', 'monthly', 'otherAdmin'] as const
    const keys = [core, `core:${ids.otherGroup}`]
    const held = new Map<string, { version: number; access: string; rows: Held }>()
    for (const as of readers) {
      for (const key of keys) {
        const [answer] = (await read(world, as, [{ key }])).subjects
        if (answer?.kind !== 'whole') continue
        held.set(`${as} ${key}`, {
          version: answer.version,
          access: answer.access,
          rows: hold(answer),
        })
      }
    }
    // Each group's core, as an organizer and a member of the first and the other's organizer hold it.
    expect(held.size).toBe(3)
    const groupIds = [ids.group, ids.otherGroup]
    async function catchUp(step: string) {
      for (const [name, device] of held) {
        const [as = 'admin', key = core] = name.split(' ')
        const reader = readers.find((one) => one === as) ?? 'admin'
        const [since] = (
          await read(world, reader, [{ key, since: device.version, access: device.access }])
        ).subjects
        if (since?.kind !== 'since') throw new Error(`${step}: ${name}: ${String(since?.kind)}`)
        apply(device.rows, since)
        const now = await whole(world, reader, key)
        expect(plain(device.rows), `${step}: ${name}`).toEqual(now.rows)
        device.version = since.version
        const players = [...(device.rows.get('players')?.values() ?? [])]
        const linked = players.some(
          (row) =>
            typeof row === 'object' &&
            row !== null &&
            'personId' in row &&
            row.personId === people.member,
        )
        expect(linked, `${step}: ${name}`).toBe(step === 'cancelled')
      }
    }
    world.ok('requestErasure', { erasureId: 'erasure-1', groupIds }, 'member')
    await catchUp('asked')
    world.ok('cancelErasure', { erasureId: 'erasure-1', groupIds }, 'member')
    await catchUp('cancelled')
  })

  /*
   * Reopening and putting back are the only ways a day leaves the history
   * for the core (C30.3): a device that holds both follows it there and back.
   */
  it('takes a day reopened or put back out of the history and into the core, and back', async () => {
    const world = harness({ subjects: true, shared: true })
    const readers = ['admin', 'member', 'dropIn'] as const
    const held = new Map<
      string,
      { as: Person; key: string; version: number; access: string; rows: Held }
    >()
    for (const as of readers) {
      for (const key of [core, history, day]) {
        const answer = await whole(world, as, key)
        held.set(`${as} ${key}`, {
          as,
          key,
          version: answer.version,
          access: answer.access,
          rows: hold(answer),
        })
      }
    }
    async function catchUp(step: string) {
      for (const [name, device] of held) {
        const [since] = (
          await read(world, device.as, [
            { key: device.key, since: device.version, access: device.access },
          ])
        ).subjects
        if (since?.kind !== 'since') throw new Error(`${step}: ${name}: ${String(since?.kind)}`)
        apply(device.rows, since)
        const now = await whole(world, device.as, device.key)
        expect(plain(device.rows), `${step}: ${name}`).toEqual(now.rows)
        device.version = since.version
      }
    }
    function holds(key: string, resource: string, id: string): boolean {
      return held.get(`admin ${key}`)?.rows.get(resource)?.has(id) ?? false
    }
    world.ok(
      'saveTally',
      {
        tallyId: 'tally-r',
        sessionId: ids.live,
        at: world.now().toISOString(),
        seq: 0,
        totalGoals: 2,
        scorers: [{ playerId: people.member, goals: 2 }],
      },
      'admin',
    )
    const finish = { sessionId: ids.live, pollId: 'poll-r', courtEntryId: 'court-r' }
    world.ok('finishSession', finish, 'admin')
    await catchUp('finished')
    expect([holds(history, 'sessions', ids.live), holds(core, 'sessions', ids.live)]).toEqual([
      true,
      false,
    ])
    world.ok('reopenSession', { sessionId: ids.live }, 'admin')
    await catchUp('reopened')
    expect([holds(history, 'sessions', ids.live), holds(core, 'sessions', ids.live)]).toEqual([
      false,
      true,
    ])
    world.ok('finishSession', finish, 'admin')
    await catchUp('finished again')
    expect(holds(history, 'sessions', ids.live)).toBe(true)
    world.ok('cancelSession', { sessionId: ids.ahead }, 'admin')
    await catchUp('cancelled')
    expect(holds(history, 'sessions', ids.ahead)).toBe(true)
    world.ok('reinstateSession', { sessionId: ids.ahead }, 'admin')
    await catchUp('put back')
    expect([holds(history, 'sessions', ids.ahead), holds(core, 'sessions', ids.ahead)]).toEqual([
      false,
      true,
    ])
  })

  it('answers whole when what the reader may see changed, or the epoch is another', async () => {
    const world = harness({ subjects: true, shared: true })
    const before = await whole(world, 'member', history)
    world.ok('updatePlayer', { playerId: people.member, role: 'admin' }, 'admin')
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
    const world = harness({ subjects: true, shared: true })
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

describe('named queries by subject', () => {
  /** A query as the API answers it: from the rows of its subjects alone, never the whole store. */
  async function bySubject(
    world: Harness,
    as: Person,
    name: QueryName,
    held: string | null = null,
    input: object = { groupId: ids.group },
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      name,
      input,
      held,
      now,
    )
  }

  async function money(
    world: Harness,
    as: Person,
    held: string | null = null,
  ): Promise<TaggedQueryResponse> {
    return await bySubject(world, as, 'groupMoney', held)
  }

  function tagOf(answer: TaggedQueryResponse): string {
    if (answer.etag === undefined) throw new Error(`untagged: ${String(answer.status)}`)
    return answer.etag
  }

  it('answers from its subjects what the whole store answers, to every reader', async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok('registerPayment', payment('pay-1', people.member, 2400), 'admin')
    world.ok('reverseEntry', { entryId: 'rev-1', targetId: 'pay-1' }, 'admin')
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      const bySubject = await money(world, as)
      const fromStore = world.query('groupMoney', { groupId: ids.group }, as)
      expect({ status: bySubject.status, body: bySubject.body }, as).toEqual(fromStore)
    }
    /* A refusal travels untagged. */
    expect((await money(world, 'outsider')).etag).toBeUndefined()
  })

  it('tells a device that holds the answer so, until something it is made of moves', async () => {
    const world = harness({ subjects: true, shared: true })
    const first = tagOf(await money(world, 'admin'))
    expect(await money(world, 'admin', first)).toMatchObject({ status: 304, etag: first })
    /* Another reader holds another answer: never theirs. */
    const member = tagOf(await money(world, 'member'))
    expect(member).not.toBe(first)
    expect((await money(world, 'member', first)).status).toBe(200)
    /* A day's answer moves only the day: the caixa is the same. */
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-q', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await money(world, 'admin', first)).status).toBe(304)
    /* Money moves the history: a new answer, a new tag. */
    world.ok('registerPayment', payment('pay-q', people.member, 2400), 'admin')
    const paid = await money(world, 'admin', first)
    expect(paid.status).toBe(200)
    expect(tagOf(paid)).not.toBe(first)
    /* A tie moves the core, which the answer's names come from. */
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.member, b: people.hired, kind: 'apart' },
      'admin',
    )
    expect((await money(world, 'admin', tagOf(paid))).status).toBe(200)
  })

  /** A tally of the live day, as the organizer saves it: the latest by `seq` stands. */
  function tally(world: Harness, id: string, seq: number, goals: number): void {
    world.ok(
      'saveTally',
      {
        tallyId: id,
        sessionId: ids.live,
        at: world.now().toISOString(),
        seq,
        totalGoals: goals,
        scorers: [{ playerId: people.member, goals }],
      },
      'admin',
    )
  }

  function formOf(answer: TaggedQueryResponse): { playerId: string; record?: { goals: number } }[] {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return (answer.body.result as { players: { playerId: string; record?: { goals: number } }[] })
      .players
  }

  it("answers a group's form from its subjects and finished days as the whole store does", async () => {
    const world = harness({ subjects: true, shared: true })
    tally(world, 'tally-1', 0, 2)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      const answer = await bySubject(world, as, 'groupForm')
      const fromStore = world.query('groupForm', { groupId: ids.group }, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
    expect((await bySubject(world, 'outsider', 'groupForm')).status).toBe(404)
    /* Not an empty answer agreeing with an empty answer: the finished day counts. */
    const scorer = formOf(await bySubject(world, 'admin', 'groupForm')).find(
      (player) => player.playerId === people.member,
    )
    expect(scorer?.record?.goals).toBe(2)
  })

  it('tells who was at each finished day, by answer or on the pitch, to every reader alike', async () => {
    const world = harness({ subjects: true, shared: true })
    function presentOf(answer: TaggedQueryResponse): Map<string, string[] | undefined> {
      if (answer.status !== 200 || !('result' in answer.body))
        throw new Error(String(answer.status))
      const players = (
        answer.body.result as { players: { playerId: string; present?: string[] }[] }
      ).players
      return new Map(players.map((player) => [player.playerId, player.present]))
    }
    /* Tonight is being played: nobody was at a finished day yet. */
    expect(
      presentOf(await bySubject(world, 'admin', 'groupForm')).get(people.member),
    ).toBeUndefined()
    /* The admin answered in and was marked absent, then played a logged game after all. */
    world.ok(
      'recordMatch',
      {
        matchId: 'm-present',
        sessionId: ids.live,
        home: {
          id: 't-home-p',
          lineup: { formation: [1], slots: [people.admin, people.monthly], bench: [] },
        },
        away: {
          id: 't-away-p',
          lineup: { formation: [1], slots: [people.hired, people.dropIn], bench: [] },
        },
        at: world.now().toISOString(),
        keepAsTeams: false,
        goals: [],
      },
      'admin',
    )
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-p', courtEntryId: 'court-p' },
      'admin',
    )
    for (const as of ['admin', 'member', 'dropIn', 'guest'] as const) {
      const present = presentOf(await bySubject(world, as, 'groupForm'))
      /* Answered in and came, with no game logged: there, though no record counts them. */
      expect(present.get(people.member), as).toEqual([ids.live])
      expect(present.get(people.guest), as).toEqual([ids.live])
      /* Marked absent, but on the pitch in a finished game of the day: there. */
      expect(present.get(people.admin), as).toEqual([ids.live])
      expect(present, as).toEqual(presentOf(await bySubject(world, 'admin', 'groupForm')))
    }
    expect((await bySubject(world, 'outsider', 'groupForm')).status).toBe(404)
  })

  it("moves a group's form when a day finishes or is corrected after, never on tonight's taps", async () => {
    const world = harness({ subjects: true, shared: true })
    const before = tagOf(await bySubject(world, 'admin', 'groupForm'))
    /* Tonight's tally is the day's: the form counts finished days only. */
    tally(world, 'tally-1', 0, 2)
    expect((await bySubject(world, 'admin', 'groupForm', before)).status).toBe(304)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
    const finished = await bySubject(world, 'admin', 'groupForm', before)
    expect(finished.status).toBe(200)
    /* Another day's answer moves only that day. */
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-f', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await bySubject(world, 'admin', 'groupForm', tagOf(finished))).status).toBe(304)
    /* A correction of the finished day is a new answer. */
    tally(world, 'tally-2', 1, 3)
    const corrected = await bySubject(world, 'admin', 'groupForm', tagOf(finished))
    expect(corrected.status).toBe(200)
    expect(
      formOf(corrected).find((player) => player.playerId === people.member)?.record?.goals,
    ).toBe(3)
    /* A reopened day counts no more until it finishes again (C30.3). */
    world.ok('reopenSession', { sessionId: ids.live }, 'admin')
    const reopened = await bySubject(world, 'admin', 'groupForm', tagOf(corrected))
    expect(reopened.status).toBe(200)
    expect(
      formOf(reopened).find((player) => player.playerId === people.member)?.record?.goals,
    ).toBeUndefined()
  })

  /** Tonight finished with two goals, and a championship of the group with one game played. */
  function stats(): Harness {
    const world = harness({ subjects: true, shared: true })
    tally(world, 'tally-s', 0, 2)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-s', courtEntryId: 'court-s' },
      'admin',
    )
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-s',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((team) => ({ teamId: `cup-s-${team}`, name: team })),
      },
      'admin',
    )
    /* A game played, as the store holds it: rosters and a whistle are another suite's matter. */
    const game = firstCupGame(world)
    const at = Instant.parse(world.now().toISOString())
    world.db.put('matches', { ...game, status: 'finished', startedAt: at, endedAt: at })
    world.db.put(
      'matchEvents',
      MatchEvent.parse({
        id: 'goal-s-1',
        matchId: game.id,
        at,
        seq: 0,
        recordedBy: people.admin,
        source: 'admin',
        status: 'official',
        type: 'goal',
        teamId: game.homeTeamId,
      }),
    )
    return world
  }

  function firstCupGame(world: Harness) {
    const game = world.db
      .rows('matches')
      .filter((row) => row.context.kind === 'competition' && row.context.competitionId === 'cup-s')
      .sort((a, b) => a.id.localeCompare(b.id))[0]
    if (game === undefined) throw new Error('No game was planned')
    return game
  }

  function statsOf(answer: TaggedQueryResponse) {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return queries.groupStats.output.parse(answer.body.result)
  }

  it("answers a group's statistics from its subjects as the whole store does, for every period", async () => {
    const world = stats()
    const inputs = [
      { groupId: ids.group },
      { groupId: ids.group, detail: 'players' },
      { groupId: ids.group, from: '2020-01-01', to: '2099-12-31' },
      { groupId: ids.group, from: '2099-01-01' },
      { groupId: ids.group, sessionIds: [], weekdays: [0, 6] },
      { groupId: ids.group, competitionIds: ['cup-s'], zone: 'Asia/Tokyo' },
      { groupId: ids.group, detail: 'players', playerId: people.member },
    ]
    for (const input of inputs) {
      for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
        const answer = await bySubject(world, as, 'groupStats', null, input)
        const fromStore = world.query('groupStats', input, as)
        expect(
          { status: answer.status, body: answer.body },
          `${as} ${JSON.stringify(input)}`,
        ).toEqual(fromStore)
      }
    }
    expect((await bySubject(world, 'outsider', 'groupStats')).status).toBe(404)
    /* Not empty agreeing with empty: the finished day and the championship game count. */
    const whole = statsOf(await bySubject(world, 'member', 'groupStats'))
    expect(whole.hasCompetitions).toBe(true)
    expect(whole.stats.totals.goals).toBeGreaterThanOrEqual(3)
    expect(whole.years.length).toBeGreaterThan(0)
    /* A player's days come with the answer when asked: tonight's two goals among them. */
    const asked = statsOf(
      await bySubject(world, 'member', 'groupStats', null, {
        groupId: ids.group,
        playerId: people.member,
      }),
    )
    expect(asked.history?.reduce((sum, day) => sum + day.totals.goals, 0)).toBeGreaterThanOrEqual(2)
    expect(whole.history).toBeUndefined()
  })

  it("moves a group's statistics with its championships, not with a day still to come", async () => {
    const world = stats()
    const held = tagOf(await bySubject(world, 'admin', 'groupStats'))
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-s', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await bySubject(world, 'admin', 'groupStats', held)).status).toBe(304)
    world.ok('updateCompetition', { competitionId: 'cup-s', name: 'Copa de Verao' }, 'admin')
    const moved = await bySubject(world, 'admin', 'groupStats', held)
    expect(moved.status).toBe(200)
  })

  it("answers a person's groups from their subjects as the whole store does", async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok('registerPayment', payment('pay-g', people.member, 2400), 'admin')
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider', 'otherAdmin'] as const) {
      const answer = await bySubject(world, as, 'myGroups', null, {})
      const fromStore = world.query('myGroups', {}, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
  })

  it("moves a person's groups when a day is set or money moves, not on a day's taps", async () => {
    const world = harness({ subjects: true, shared: true })
    const first = tagOf(await bySubject(world, 'member', 'myGroups', null, {}))
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-g', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await bySubject(world, 'member', 'myGroups', first, {})).status).toBe(304)
    world.ok('registerPayment', payment('pay-g', people.member, 2400), 'admin')
    expect((await bySubject(world, 'member', 'myGroups', first, {})).status).toBe(200)
  })

  /** Tonight played and finished: the member scored twice in `ids.group`. */
  function played(): Harness {
    const world = harness({ subjects: true, shared: true })
    tally(world, 'tally-c', 0, 2)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-c', courtEntryId: 'court-c' },
      'admin',
    )
    return world
  }

  type CareerAnswer = { groups: { groupId: string }[]; numbers?: { goals: number } }

  function careerOf(answer: TaggedQueryResponse): CareerAnswer {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return answer.body.result as CareerAnswer
  }

  it('answers a career from its subjects as the whole store does, to every reader', async () => {
    const world = played()
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider', 'otherAdmin'] as const) {
      for (const input of [{}, { playerId: people.member }, { groupId: ids.group }]) {
        const answer = await bySubject(world, as, 'career', null, input)
        const fromStore = world.query('career', input, as)
        expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
      }
    }
    expect(careerOf(await bySubject(world, 'member', 'career', null, {})).numbers?.goals).toBe(2)
  })

  it("shows another person's career only in the groups both are in, and a stranger nothing", async () => {
    const world = played()
    /* A teammate sees the goals of the group they share. */
    const teammate = careerOf(
      await bySubject(world, 'admin', 'career', null, { playerId: people.member }),
    )
    expect(teammate.numbers?.goals).toBe(2)
    /* The organizer of the member's other group sees that group alone, none of ours. */
    const elsewhere = careerOf(
      await bySubject(world, 'otherAdmin', 'career', null, { playerId: people.member }),
    )
    expect(elsewhere.groups.map((group) => group.groupId)).not.toContain(ids.group)
    expect(elsewhere.numbers?.goals ?? 0).toBe(0)
    /* A stranger cannot tell a player from nobody. */
    const known = await bySubject(world, 'outsider', 'career', null, { playerId: people.member })
    const nobody = await bySubject(world, 'outsider', 'career', null, { playerId: 'p-nobody' })
    expect(known.body).toEqual(nobody.body)
  })

  it("counts a career day's games in all, and names nobody else who played them", async () => {
    const world = played()
    const answer = await bySubject(world, 'member', 'career', null, {})
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    const career = answer.body.result as {
      peladas: { sessionId: string; dayMatches?: number }[]
    }
    const tonight = career.peladas.find((day) => day.sessionId === ids.live)
    const finished = world.db
      .rows('matches')
      .filter(
        (match) =>
          match.status === 'finished' &&
          match.context.kind === 'session' &&
          match.context.sessionId === ids.live,
      ).length
    expect(tonight?.dayMatches).toBe(finished)
    /* A count of the day, never who else was there. */
    for (const other of [people.admin, people.monthly, people.dropIn, people.guest]) {
      expect(JSON.stringify(career)).not.toContain(other)
    }
  })

  it("moves no held history answer while a finished day's poll takes votes", async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-c', courtEntryId: 'court-c' },
      'admin',
    )
    const held = (await bySubject(world, 'member', 'groupForm', null, { groupId: ids.group })).etag
    expect(held).toBeDefined()
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-c', ranking: [people.monthly] },
      'member',
    )
    const again = await bySubject(world, 'member', 'groupForm', held ?? null, {
      groupId: ids.group,
    })
    expect(again.status).toBe(304)
  })

  it("leaves a career where it was while the day's poll takes votes", async () => {
    const world = played()
    const held = (await bySubject(world, 'member', 'career', null, {})).etag ?? ''
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-c', ranking: [people.monthly] },
      'member',
    )
    expect((await bySubject(world, 'member', 'career', held, {})).status).toBe(304)
  })

  it('keeps a career in a group left as its own, and moves it on a correction there', async () => {
    const world = played()
    const membershipId = world.player('member')?.membershipId
    if (membershipId === undefined) throw new Error('The member has no membership')
    world.ok('removeMember', { membershipId }, 'admin')
    const left = await bySubject(world, 'member', 'career', null, {})
    expect({ status: left.status, body: left.body }).toEqual(world.query('career', {}, 'member'))
    expect(careerOf(left).numbers?.goals).toBe(2)
    expect(careerOf(left).groups.map((group) => group.groupId)).toContain(ids.group)
    /* Their teammates no longer share the group: nothing of it to them. */
    const former = careerOf(
      await bySubject(world, 'admin', 'career', null, { playerId: people.member }),
    )
    expect(former.groups).toEqual([])
    /* A correction of a day they played is a new answer for them. */
    const held = left.etag ?? ''
    expect((await bySubject(world, 'member', 'career', held, {})).status).toBe(304)
    tally(world, 'tally-c2', 1, 3)
    const corrected = await bySubject(world, 'member', 'career', held, {})
    expect(corrected.status).toBe(200)
    expect(careerOf(corrected).numbers?.goals).toBe(3)
  })

  it('names what an answer read, so a device asks again when it moves', async () => {
    const world = harness({ subjects: true })
    const answered = await bySubject(world, 'member', 'groupStats')
    expect(answered.reads).toEqual([core, history, cupsHead(ids.group)])
    const held = answered.etag ?? null
    const again = await bySubject(world, 'member', 'groupStats', held)
    expect(again.status).toBe(304)
    expect(again.reads).toEqual(answered.reads)
    /* An outsider is refused: nothing is named. */
    expect((await bySubject(world, 'outsider', 'groupStats')).reads).toBeUndefined()
    /* A reader in very many groups is told to ask again on any move. */
    const many = Array.from({ length: 200 }, (_, index) => `core:group-${String(index)}`)
    expect(readsValue(many)).toBe('*')
    expect(readsOf(readsValue(many))).toBe('everything')
    expect(readsOf(readsValue([core, history]))).toEqual([core, history])
    expect(readsOf(null)).toBeUndefined()
  })

  it("names a group's days to its members, any role, and to nobody else", async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-labels', courtEntryId: 'court-labels' },
      'admin',
    )
    const input = {
      groupId: ids.group,
      sessionIds: [ids.live, ids.ahead, ids.otherLive, 'session-none'],
      latest: 5,
    }
    for (const as of ['admin', 'member', 'guest', 'dropIn'] as const) {
      const answer = await bySubject(world, as, 'dayLabels', null, input)
      expect({ status: answer.status, body: answer.body }, as).toEqual(
        world.query('dayLabels', input, as),
      )
      const result: unknown = answer.status === 200 ? Reflect.get(answer.body, 'result') : undefined
      const days: unknown =
        typeof result === 'object' && result !== null ? Reflect.get(result, 'days') : []
      const listed = Array.isArray(days) ? days : []
      /* Its own days alone, another group's and an unknown one left out; a label, never its money. */
      expect(keysOf('sessions', listed).sort(), as).toEqual([ids.ahead, ids.live].sort())
      for (const day of listed) {
        expect(Object.keys(day as object).sort(), as).toEqual(
          expect.arrayContaining(['id', 'startsAt', 'status', 'venueId']),
        )
        expect(day, as).not.toHaveProperty('courtCost')
      }
    }
    /* The latest finished days, with nothing asked by id: the open one is the core's to show. */
    const latest = world.query('dayLabels', { groupId: ids.group, latest: 5 }, 'member')
    expect(JSON.stringify(latest)).toContain(ids.live)
    expect(JSON.stringify(latest)).not.toContain(ids.ahead)
    /* Someone in no group of ours, the other group's organizer, a visitor, someone who left: not found. */
    world.db.put(
      'players',
      Player.parse({
        id: 'p-visitor~group-1',
        firstName: 'Renan',
        ageBand: 'adult',
        groupId: ids.group,
        personId: people.outsider,
        linkedAt: '2026-12-01T12:00:00.000Z',
        standing: { kind: 'visitor' },
      }),
    )
    world.ok('removeMember', { membershipId: `m-${people.dropIn}-${ids.group}` }, 'admin')
    for (const as of ['outsider', 'otherAdmin', 'dropIn'] as const) {
      expect((await bySubject(world, as, 'dayLabels', null, input)).status, as).toBe(404)
      expect(world.query('dayLabels', input, as), as).toMatchObject({ status: 404 })
    }
    expect(world.query('dayLabels', input, null)).toMatchObject({ status: 401 })
  })

  it('answers the receipts asked by id as the history sends them, to each reader (C27.15)', async () => {
    const world = harness({ subjects: true, shared: true })
    function upload(id: string, by: string, groupId: string = ids.group) {
      world.db.put('attachments', {
        id: AttachmentId.parse(id),
        groupId: GroupId.parse(groupId),
        name: 'comprovante.jpg',
        contentType: 'image/jpeg',
        size: 1000,
        uploadedBy: PlayerId.parse(by),
        at: Instant.parse(start),
      })
    }
    upload('side-receipt', people.hired)
    upload('court-receipt', people.admin)
    upload('pix', people.member)
    upload('loose', people.monthly)
    upload('elsewhere', people.otherAdmin, ids.otherGroup)
    function spent(entryId: string, paidBy: string, among: string[], attachments: string[]) {
      return {
        entryId,
        groupId: ids.group,
        category: 'referee',
        amount: 6000,
        paidBy,
        date: '2026-12-10',
        split: { method: 'equal', among },
        attachments,
      }
    }
    world.ok(
      'recordExpense',
      spent('side', people.monthly, [people.monthly, people.dropIn], ['side-receipt']),
      'admin',
    )
    world.ok('recordExpense', spent('court', 'pot', ['pot'], ['court-receipt']), 'admin')
    /* A reversed entry keeps its receipt, as it keeps its place in the history. */
    world.ok('reverseEntry', { entryId: 'court-back', targetId: 'court' }, 'admin')
    world.ok(
      'claimPayment',
      { claimId: 'claim', groupId: ids.group, amount: 2500, method: 'pix', attachments: ['pix'] },
      'member',
    )
    const input = {
      groupId: ids.group,
      ids: ['side-receipt', 'court-receipt', 'pix', 'loose', 'elsewhere', 'unknown'],
    }
    const readers = ['admin', 'member', 'monthly', 'dropIn', 'hired', 'guest'] as const
    /* The oracle: what the group's history sends this reader, of the ids asked. */
    async function fromHistory(as: Person): Promise<string[]> {
      const sent = keysOf('attachments', (await whole(world, as, history)).rows.attachments)
      return sent.filter((id) => input.ids.includes(id)).sort()
    }
    async function answered(as: Person): Promise<string[]> {
      const answer = await bySubject(world, as, 'receipts', null, input)
      expect({ status: answer.status, body: answer.body }, as).toEqual(
        world.query('receipts', input, as),
      )
      const result: unknown = answer.status === 200 ? Reflect.get(answer.body, 'result') : undefined
      const rows: unknown =
        typeof result === 'object' && result !== null ? Reflect.get(result, 'receipts') : []
      return keysOf('attachments', Array.isArray(rows) ? rows : [])
    }
    async function same(): Promise<Map<string, string[]>> {
      const each = new Map<string, string[]>()
      for (const as of readers) {
        const got = await answered(as)
        expect(got, as).toEqual(await fromHistory(as))
        each.set(as, got)
      }
      return each
    }
    /* The default, `spending`: the pot's receipt to everyone, the split's to its players. */
    let each = await same()
    expect(each.get('member')).toEqual(['court-receipt', 'pix'])
    expect(each.get('monthly')).toEqual(['court-receipt', 'loose', 'side-receipt'])
    expect(each.get('admin')).toEqual(['court-receipt', 'pix', 'side-receipt'])
    /* Never another group's file, though its id is asked; nor an unknown one. */
    for (const got of each.values()) expect(got).not.toContain('elsewhere')
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'own' } },
      'admin',
    )
    each = await same()
    expect(each.get('member')).toEqual(['pix'])
    expect(each.get('dropIn')).toEqual(['side-receipt'])
    world.ok(
      'setLedgerSettings',
      { groupId: ids.group, settings: { recording: 'organizers', visibility: 'everything' } },
      'admin',
    )
    each = await same()
    /* Seeing everyone's entries is not reading another's claim. */
    expect(each.get('monthly')).toEqual(['court-receipt', 'loose', 'side-receipt'])
    /* Someone in no group of ours, the other group's organizer, someone who left: not found. */
    world.ok('removeMember', { membershipId: `m-${people.dropIn}-${ids.group}` }, 'admin')
    for (const as of ['outsider', 'otherAdmin', 'dropIn'] as const) {
      expect((await bySubject(world, as, 'receipts', null, input)).status, as).toBe(404)
      expect(world.query('receipts', input, as), as).toMatchObject({ status: 404 })
    }
    expect(world.query('receipts', input, null)).toMatchObject({ status: 401 })
  })

  it('tells a device that holds the days named so, until one of them finishes', async () => {
    const world = harness({ subjects: true, shared: true })
    const input = { groupId: ids.group, sessionIds: [ids.live], latest: 3 }
    const first = tagOf(await bySubject(world, 'member', 'dayLabels', null, input))
    expect(await bySubject(world, 'member', 'dayLabels', first, input)).toMatchObject({
      status: 304,
    })
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-tag', courtEntryId: 'court-tag' },
      'admin',
    )
    const after = await bySubject(world, 'member', 'dayLabels', first, input)
    expect(after.status).toBe(200)
    expect(tagOf(after)).not.toBe(first)
    expect(JSON.stringify(after.body)).toContain('"finished"')
  })
})

describe('reviews and trust by subject', () => {
  async function bySubject(
    world: Harness,
    as: Person,
    name: QueryName,
    input: object,
    held: string | null = null,
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      name,
      input,
      held,
      now,
    )
  }

  function resultOf(answer: TaggedQueryResponse): unknown {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return answer.body.result
  }

  /** The live day finished: everyone who came played together. */
  function played(): Harness {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
    return world
  }

  function review(world: Harness, id: string, as: Person, of: Person, overall: number): void {
    world.ok(
      'reviewPlayer',
      {
        reviewId: id,
        groupId: ids.group,
        playerId: people[of],
        overall,
        attributes: as === 'monthly' ? { pace: { kind: 'simple', value: 90 } } : {},
      },
      as,
    )
  }

  const readers = ['admin', 'member', 'monthly', 'dropIn', 'guest', 'outsider'] as const
  const asked = {
    playerReviews: { groupId: ids.group, playerId: people.member },
    reviewOptions: {
      groupId: ids.group,
      playerId: people.member,
      anchor: { kind: 'session', sessionId: ids.live },
    },
    trustProfile: {
      groupId: ids.group,
      playerIds: [people.member, people.monthly, people.guest, people.outsider],
    },
  } as const

  it('answers from their subjects and finished days what the whole store answers, to every reader', async () => {
    const world = played()
    review(world, 'r-1', 'monthly', 'member', 70)
    review(world, 'r-2', 'dropIn', 'member', 74)
    world.ok('vouchFor', { vouchId: 'v-1', groupId: ids.group, playerId: people.guest }, 'admin')
    world.ok('registerPayment', payment('pay-t', people.monthly, 2400), 'admin')
    for (const [name, input] of Object.entries(asked)) {
      for (const as of readers) {
        const answer = await bySubject(world, as, name as QueryName, input)
        const fromStore = world.query(name as QueryName, input, as)
        expect({ status: answer.status, body: answer.body }, `${name} as ${as}`).toEqual(fromStore)
      }
      expect((await bySubject(world, 'outsider', name as QueryName, input)).status).toBe(404)
    }
  })

  type Reviews = {
    access: string
    reviewers?: number
    overall?: { value: number; reviewers: number }
    voices?: object
    groups: { group: string }[]
    attributesHeld: boolean
    trend: { reviewers: number }[]
    mine: { reviewerId: string }[]
  }

  it("gives a number only from three reviewers, each voice only to the organizers, and nobody's review but the asker's own", async () => {
    const world = played()
    review(world, 'r-1', 'monthly', 'member', 70)
    review(world, 'r-2', 'dropIn', 'member', 74)
    const few = resultOf(
      await bySubject(world, 'hired', 'playerReviews', asked.playerReviews),
    ) as Reviews
    expect(few).toMatchObject({ access: 'tooFew', reviewers: 2, groups: [], trend: [] })
    expect(few.overall).toBeUndefined()
    expect(few.mine).toEqual([])
    const admin = resultOf(
      await bySubject(world, 'admin', 'playerReviews', asked.playerReviews),
    ) as Reviews
    expect(admin.access).toBe('everything')
    expect(admin.overall?.reviewers).toBe(2)
    expect(admin.voices).toBeDefined()
    expect(admin.groups.map((row) => row.group)).toEqual(['pace'])
    review(world, 'r-3', 'hired', 'member', 78)
    const three = resultOf(
      await bySubject(world, 'hired', 'playerReviews', asked.playerReviews),
    ) as Reviews
    expect(three).toMatchObject({ access: 'consensus', reviewers: 3, overall: { reviewers: 3 } })
    expect(three.voices).toBeUndefined()
    /* One person rated the pace: held back, said to be held. */
    expect(three.groups).toEqual([])
    expect(three.attributesHeld).toBe(true)
    expect(three.trend.every((point) => point.reviewers >= 3)).toBe(true)
    expect(three.mine.map((row) => row.reviewerId)).toEqual([people.hired])
    /* The person reviewed reads the consensus of themself and nobody's review. */
    const own = resultOf(
      await bySubject(world, 'member', 'playerReviews', asked.playerReviews),
    ) as Reviews
    expect(own).toMatchObject({ access: 'consensus', mine: [] })
  })

  type Options = {
    refusal?: string
    options: { about?: { kind: string }; names?: { number?: number; at?: string } }[]
  }

  const reviewOptions = {
    groupId: ids.group,
    playerId: people.member,
    anchor: { kind: 'session', sessionId: ids.live },
  }

  /** By subject, and checked against the whole store's answer. */
  async function optionsOf(world: Harness, as: Person, input: object = reviewOptions) {
    const answer = await bySubject(world, as, 'reviewOptions', input)
    const fromStore = world.query('reviewOptions', input, as)
    expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    return resultOf(answer) as Options
  }

  it('offers only what a send would accept, and says why not', async () => {
    const world = played()
    const options = await optionsOf(world, 'monthly')
    expect(options.refusal).toBeUndefined()
    /* The day comes with what names it: its date, from the history. */
    const startsAt = world.db.get('sessions', ids.live)?.startsAt
    expect(options.options).toEqual([
      {},
      { about: { kind: 'session', sessionId: ids.live }, names: { at: startsAt } },
    ])
    for (const option of options.options) {
      world.ok(
        'reviewPlayer',
        {
          reviewId: `r-${option.about?.kind ?? 'overall'}`,
          groupId: ids.group,
          playerId: people.member,
          overall: 60,
          attributes: {},
          ...option,
        },
        'monthly',
      )
    }
    const self = await optionsOf(world, 'member')
    expect(self).toEqual({
      groupId: ids.group,
      playerId: people.member,
      refusal: 'self',
      options: [],
    })
  })

  it('names the day and the game a review is about, as served, to whoever may read that review', async () => {
    const world = harness({ subjects: true, shared: true })
    function side(id: string, players: string[]) {
      return { id, lineup: { formation: [players.length - 1], slots: players, bench: [] } }
    }
    world.ok(
      'recordMatch',
      {
        matchId: 'm-label',
        sessionId: ids.live,
        home: side('t-home', [people.member, people.admin]),
        away: side('t-away', [people.monthly, people.dropIn]),
        at: world.now().toISOString(),
        keepAsTeams: true,
        goals: [],
      },
      'admin',
    )
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-l', courtEntryId: 'court-l' },
      'admin',
    )
    const offered = await optionsOf(world, 'monthly')
    const game = offered.options.find((option) => option.about?.kind === 'match')
    expect(game).toMatchObject({ names: { number: 1 } })
    for (const about of [
      { kind: 'session', sessionId: ids.live },
      { kind: 'match', matchId: 'm-label' },
    ] as const) {
      world.ok(
        'reviewPlayer',
        {
          reviewId: `r-label-${about.kind}`,
          groupId: ids.group,
          playerId: people.member,
          overall: 72,
          attributes: {},
          about,
        },
        'monthly',
      )
    }
    const input = { groupId: ids.group, playerId: people.member }
    for (const as of ['admin', 'member', 'monthly', 'dropIn'] as const) {
      const answer = await bySubject(world, as, 'playerReviews', input)
      const fromStore = world.query('playerReviews', input, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
    type Named = { abouts?: { about: { kind: string }; names: { number?: number; at?: string } }[] }
    const own = resultOf(await bySubject(world, 'monthly', 'playerReviews', input)) as Named
    expect(own.abouts?.map((entry) => entry.about.kind).sort()).toEqual(['match', 'session'])
    expect(own.abouts?.find((entry) => entry.about.kind === 'match')?.names.number).toBe(1)
    /* The organizers read every review, so every name; a teammate, none of another's. */
    const organizer = resultOf(await bySubject(world, 'admin', 'playerReviews', input)) as Named
    expect(organizer.abouts).toHaveLength(2)
    const other = resultOf(await bySubject(world, 'dropIn', 'playerReviews', input)) as Named
    expect(other.abouts).toEqual([])
  })

  it('offers a championship both played and its days, read by its cups head, and moves with its games', async () => {
    const world = played()
    const fit = presetFor('knockout', 4, {
      league: 'Liga',
      groups: 'Grupos',
      knockout: 'Mata-mata',
      playoff: 'Play-off',
      final: 'Final',
      swiss: 'Suico',
      doubleElimination: 'Dupla',
    })
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-r',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((key) => ({ teamId: `cup-r-${key}`, name: key })),
      },
      'admin',
    )
    const competitionAnchor = {
      ...reviewOptions,
      anchor: { kind: 'competition', competitionId: 'cup-r' },
    }
    /* No game is over: nothing about it is offered. */
    const before = await bySubject(world, 'monthly', 'reviewOptions', competitionAnchor)
    expect(JSON.stringify(resultOf(before))).not.toContain('cup-r')
    const game = world.db
      .rows('matches')
      .find((row) => row.context.kind === 'competition' && row.context.competitionId === 'cup-r')
    const competition = world.db.get('competitions', 'cup-r')
    if (game === undefined || competition === undefined) {
      throw new Error('The first game was not scheduled')
    }
    const sides = new Map([
      [game.homeTeamId, people.member],
      [game.awayTeamId, people.monthly],
    ])
    world.ok(
      'changeCompetitionTeams',
      {
        competitionId: 'cup-r',
        changes: competition.teams.flatMap((team) => {
          const playerId = sides.get(team.id)
          return playerId === undefined
            ? []
            : [
                {
                  teamId: team.id,
                  before: team,
                  after: { ...team, lineup: { ...team.lineup, bench: [playerId] } },
                },
              ]
        }),
      },
      'admin',
    )
    world.ok('startMatch', { matchId: game.id, at: '2026-06-02T12:00:00.000Z' }, 'admin')
    world.ok('finishMatch', { matchId: game.id, at: '2026-06-02T12:20:00.000Z' }, 'admin')
    const after = await bySubject(world, 'monthly', 'reviewOptions', competitionAnchor, before.etag)
    expect(after.status).toBe(200)
    const offered = (await optionsOf(world, 'monthly', competitionAnchor)).options.map(
      (option) => option.about?.kind ?? 'overall',
    )
    expect(offered).toContain('competition')
    expect(offered).toContain('day')
  })

  type Trust = {
    players: { playerId: string; vouched: boolean; hasDebt?: boolean; games: number }[]
    sessionIds: string[]
  }

  it('says who owes only where the caixa shows that balance, and leaves out who the group does not hold', async () => {
    const world = played()
    world.ok('vouchFor', { vouchId: 'v-1', groupId: ids.group, playerId: people.guest }, 'admin')
    const admin = resultOf(
      await bySubject(world, 'admin', 'trustProfile', asked.trustProfile),
    ) as Trust
    expect(admin.players.map((row) => row.playerId)).toEqual([
      people.member,
      people.monthly,
      people.guest,
    ])
    expect(admin.players.every((row) => row.hasDebt !== undefined)).toBe(true)
    expect(admin.players.find((row) => row.playerId === people.guest)?.vouched).toBe(true)
    /* It names the days it counted: the finished ones, so a device counts the rest itself. */
    const finished = world.db
      .rows('sessions')
      .filter((row) => row.groupId === ids.group && row.status === 'finished')
      .map((row) => row.id)
    expect([...admin.sessionIds].sort()).toEqual([...finished].sort())
    expect(finished.length).toBeGreaterThan(0)
    /* The caixa shows a member only their own balance. */
    const member = resultOf(
      await bySubject(world, 'member', 'trustProfile', asked.trustProfile),
    ) as Trust
    expect(
      member.players.filter((row) => row.hasDebt !== undefined).map((row) => row.playerId),
    ).toEqual([people.member])
  })

  it("moves a player's reviews when a review is written, not on a day's taps", async () => {
    const world = played()
    const first = await bySubject(world, 'monthly', 'playerReviews', asked.playerReviews)
    const tag = first.etag ?? ''
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-r', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect(
      (await bySubject(world, 'monthly', 'playerReviews', asked.playerReviews, tag)).status,
    ).toBe(304)
    review(world, 'r-1', 'dropIn', 'member', 70)
    expect(
      (await bySubject(world, 'monthly', 'playerReviews', asked.playerReviews, tag)).status,
    ).toBe(200)
    /* Another day is another tag: who is a minor turns with the calendar. */
    const today =
      (await bySubject(world, 'monthly', 'playerReviews', asked.playerReviews)).etag ?? ''
    world.at('2026-12-20T12:00:00.000Z')
    expect(
      (await bySubject(world, 'monthly', 'playerReviews', asked.playerReviews, today)).status,
    ).toBe(200)
  })
})

describe("the caixa's views", () => {
  const live = { scope: { kind: 'session', id: ids.live } }

  /** A day's caixa: a fee settled later, a fee still open, and a fee taken back by a reversal of no day. */
  function day(): Harness {
    const world = harness({ subjects: true, shared: true })
    const fee = { groupId: ids.group, reason: 'other', sessionId: ids.live }
    world.ok(
      'addCharge',
      { ...fee, entryId: 'fee-member', playerId: people.member, amount: 1500 },
      'admin',
    )
    world.ok(
      'addCharge',
      { ...fee, entryId: 'fee-drop-in', playerId: people.dropIn, amount: 1500 },
      'admin',
    )
    world.ok(
      'addCharge',
      { ...fee, entryId: 'fee-gone', playerId: people.guest, amount: 700 },
      'admin',
    )
    world.ok('reverseEntry', { entryId: 'rev-gone', targetId: 'fee-gone' }, 'admin')
    /* Settling the day's fee counts on the day, though the payment names no day. */
    world.ok(
      'registerPayment',
      { ...payment('pay-fee', people.member, 1500), settles: 'fee-member' },
      'admin',
    )
    world.ok('registerPayment', payment('pay-loose', people.monthly, 900), 'admin')
    return world
  }

  function viewOf(world: Harness, as: Person, input: object) {
    const answer = world.query('groupMoney', { groupId: ids.group, ...input }, as)
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return answer.body.result as {
      monthlyDue?: boolean
      myBalance: number
      inView?: {
        entries: number
        positions: { party: string; amount: number }[]
        balances: { playerId: string; balance: number }[]
        pairwiseDebts: { from: string; to: string }[]
        fees?: { count: number; paid: number; amount: number }
        shared?: { amount: number; people: number }
      }
    }
  }

  it("counts a view's fees and what its players carry, of what the asker may see", () => {
    const world = day()
    world.ok(
      'recordExpense',
      {
        groupId: ids.group,
        entryId: 'day-food',
        category: 'food',
        amount: 3000,
        paidBy: 'pot',
        date: '2026-12-10',
        sessionId: ids.live,
        split: { method: 'equal', among: [people.member, people.dropIn] },
      },
      'admin',
    )
    const all = viewOf(world, 'admin', { view: live }).inView
    /* The reversed fee is gone; the member's is paid, the drop-in's is not. */
    expect(all?.fees).toEqual({ count: 2, paid: 1, amount: 3000 })
    expect(all?.shared).toEqual({ amount: 3000, people: 2 })
    /* The drop-in counts only the fees they may see: their own, unpaid. */
    expect(viewOf(world, 'dropIn', { view: live }).inView?.fees).toEqual({
      count: 1,
      paid: 0,
      amount: 1500,
    })
  })

  it('counts in a day what was charged there and the payments that settle it, after reversals', () => {
    const world = day()
    const view = viewOf(world, 'admin', { view: live }).inView
    const owed = new Map(view?.balances.map((row) => [row.playerId, row.balance]))
    expect(owed.get(people.dropIn)).toBe(1500)
    expect(owed.get(people.member) ?? 0).toBe(0)
    /* The reversal is of no day, and still takes the guest's fee out of it. */
    expect(owed.get(people.guest) ?? 0).toBe(0)
    /* A payment of no fee is not the day's. */
    expect(owed.has(people.monthly)).toBe(false)
    /* fee-member, fee-drop-in and pay-fee. */
    expect(view?.entries).toBe(3)
  })

  it("shows a member only their own place in a view, everyone's to who sees everything", () => {
    const world = day()
    const mine = viewOf(world, 'dropIn', { view: live }).inView
    expect(mine?.balances.map((row) => row.playerId)).toEqual([people.dropIn])
    for (const debt of mine?.pairwiseDebts ?? []) {
      expect([debt.from, debt.to]).toContain(people.dropIn)
    }
    /* Another member does not learn what the drop-in owes; who sees everything does. */
    function owesDropIn(as: Person): boolean {
      const rows = viewOf(world, as, { view: live }).inView?.balances ?? []
      return rows.some((row) => row.playerId === people.dropIn)
    }
    expect(owesDropIn('member')).toBe(false)
    expect(owesDropIn('admin')).toBe(true)
  })

  /*
   * The caixa shows a member's own place ("Sua situação") in the view they
   * chose, beside the view's entries: never what they carry elsewhere
   * (2026-12-12, a Copa view showed the whole caixa's debts).
   */
  it("counts a member's own place in a view by the view alone, the whole caixa's apart", () => {
    const world = day()
    /* The monthly paid the pot 900 for nothing of the day. */
    expect(viewOf(world, 'monthly', {}).myBalance).toBe(-900)
    const elsewhere = viewOf(world, 'monthly', { view: live }).inView
    expect(elsewhere?.positions).toEqual([])
    expect(elsewhere?.pairwiseDebts).toEqual([])
    /* The drop-in owes the day's fee: their place in the day says so, and only theirs. */
    expect(viewOf(world, 'dropIn', { view: live }).inView?.positions).toEqual([
      { party: people.dropIn, amount: 1500 },
    ])
  })

  it('refuses a time zone it does not know, rather than failing on the first day it reads', () => {
    const world = day()
    const answer = world.query(
      'groupMoney',
      { groupId: ids.group, view: live, zone: 'Mars/Olympus' },
      'admin',
    )
    expect(answer.status).toBe(400)
  })

  it("tells who manages the caixa whether this month's fee is still to charge, nobody else", () => {
    const world = day()
    expect(viewOf(world, 'admin', { month: '2026-12' }).monthlyDue).toBe(true)
    expect(viewOf(world, 'member', { month: '2026-12' }).monthlyDue).toBeUndefined()
  })

  it('answers a view from its subjects as the whole store does, with a tag of its own', async () => {
    const world = day()
    const kept = world.subjectLog
    if (kept === undefined) throw new Error('This world keeps no subjects')
    const log: SubjectLog = kept
    async function ask(as: Person, input: object, held: string | null = null) {
      const now = world.now()
      return await answerQueryBySubject(
        mockSubjectSource(world.db, log),
        mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
        'groupMoney',
        { groupId: ids.group, ...input },
        held,
        now,
      )
    }
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      for (const input of [
        { view: live },
        { view: { person: people.member } },
        { month: '2026-12' },
      ]) {
        const answer = await ask(as, input)
        const fromStore = world.query('groupMoney', { groupId: ids.group, ...input }, as)
        expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
      }
    }
    /* However long the input, the tag stays short: it holds a digest of it. */
    const long = await ask('admin', {
      view: { from: '2026-01-01', to: '2026-12-31', person: people.member, category: 'court' },
      zone: 'America/Argentina/Buenos_Aires',
    })
    expect(long.etag?.length ?? 0).toBeLessThan(200)
    /* A tag held for the whole caixa never answers for a day of it. */
    const whole = await ask('admin', {})
    const held = whole.etag ?? ''
    expect((await ask('admin', {}, held)).status).toBe(304)
    expect((await ask('admin', { view: live }, held)).status).toBe(200)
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
    const world = harness({ subjects: true, shared: true })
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
    const world = harness({ subjects: true, shared: true })
    expect((await page(world, 'admin', 'ledger', 'reviewer=x')).status).toBe(400)
    expect((await page(world, 'admin', 'ledger', 'player=a&player=b')).status).toBe(400)
    expect((await page(world, 'admin', 'overrides', 'player=x')).status).toBe(200)
  })

  it("counts a payment of a fee in the fee's day, as the caixa does", async () => {
    const world = harness({ subjects: true, shared: true })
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

  /*
   * A championship's page holds what a player paid for it and split, beside
   * what the pot paid (2026-12-12: the Copa's trophy seemed missing from the
   * caixa's list; the page had it, the list drew it only once scrolled to).
   */
  it("answers a championship's spending, whoever paid it", async () => {
    const world = harness({ subjects: true, shared: true })
    const [cup] = createSeed(new Date(start)).competitions
    if (cup === undefined) throw new Error('The seed has no championship')
    world.db.put('competitions', {
      ...cup,
      id: CompetitionId.parse('cup-page'),
      groupId: GroupId.parse(ids.group),
    })
    const spend = {
      groupId: ids.group,
      category: 'equipment',
      amount: 24000,
      date: '2026-11-30',
      split: { method: 'equal', among: [people.admin, people.member, people.dropIn] },
    }
    world.ok(
      'recordExpense',
      { ...spend, entryId: 'trophy', paidBy: people.admin, competitionId: 'cup-page' },
      'admin',
    )
    world.ok(
      'recordExpense',
      { ...spend, entryId: 'referee', paidBy: 'pot', competitionId: 'cup-page' },
      'admin',
    )
    world.ok('recordExpense', { ...spend, entryId: 'elsewhere', paidBy: people.admin }, 'admin')
    expect(idsOf(await page(world, 'admin', 'ledger', 'competition=cup-page'))).toEqual([
      'referee',
      'trophy',
    ])
  })

  it("answers a rateio's own spending and payments, never a fee", async () => {
    const world = harness({ subjects: true, shared: true })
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
    /* A category is an expense's: a payment or a fee has none. */
    expect(idsOf(await page(world, 'admin', 'ledger', 'category=food'))).toEqual(['bbq', 'not-bbq'])
    expect(idsOf(await page(world, 'admin', 'ledger', 'category=food&pool=pool-bbq'))).toEqual([
      'bbq',
    ])
  })

  it('answers an edited entry where it is now, never where it was', async () => {
    const world = harness({ subjects: true, shared: true })
    for (const poolId of ['pool-a', 'pool-b']) {
      world.ok(
        'createPool',
        { poolId, groupId: ids.group, name: poolId, members: [people.member] },
        'admin',
      )
    }
    const spend = {
      groupId: ids.group,
      category: 'food',
      amount: 3000,
      paidBy: 'pot',
      date: '2026-12-01',
      split: { method: 'equal', among: [people.member] },
    }
    world.ok('recordExpense', { ...spend, entryId: 'v1', poolId: 'pool-a' }, 'admin')
    world.ok(
      'recordExpense',
      { ...spend, entryId: 'v2', poolId: 'pool-b', date: '2026-12-03', replacesId: 'v1' },
      'admin',
    )
    expect(idsOf(await page(world, 'admin', 'ledger', 'pool=pool-a'))).toEqual([])
    expect(idsOf(await page(world, 'admin', 'ledger', 'pool=pool-b'))).toEqual(['v2'])
    expect(idsOf(await page(world, 'admin', 'ledger', 'from=2026-12-01&to=2026-12-01'))).toEqual([])
    /* Unfiltered, the history is whole: the old version is still there. */
    expect(idsOf(await page(world, 'admin', 'ledger', ''))).toEqual(
      expect.arrayContaining(['v1', 'v2']),
    )
  })

  it("cuts by calendar day in the group's zone, an expense on its own date", async () => {
    /* 01:00 UTC on the 11th is still the evening of the 10th in Sao Paulo. */
    const world = harness({ subjects: true, shared: true })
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

  it("reads a day range with no zone on the group's own clock (C25.14)", async () => {
    /* 01:00 UTC on the 11th: the evening of the 10th in Sao Paulo, the morning of the 11th in Tokyo. */
    const world = harness({ subjects: true, shared: true })
    const group = world.db.get('groups', ids.group)
    if (group === undefined) throw new Error('No group')
    /* Kept on the row as the release that writes it will keep it (shape 11). */
    world.db.put('groups', { ...group, timeZone: 'Asia/Tokyo' })
    world.at('2026-12-11T01:00:00.000Z')
    world.ok('registerPayment', payment('pay-night', people.member, 2400), 'admin')
    const day = 'from=2026-12-11&to=2026-12-11'
    expect(idsOf(await page(world, 'admin', 'ledger', day))).toEqual(['pay-night'])
    expect(idsOf(await page(world, 'admin', 'ledger', `${day}&zone=America/Sao_Paulo`))).toEqual([])
    /* A page with no day range takes no zone at all. */
    expect(idsOf(await page(world, 'admin', 'ledger', ''))).toContain('pay-night')
  })

  it('refuses a day range that is not one, or on a history it does not cut', async () => {
    const world = harness({ subjects: true, shared: true })
    for (const query of [
      'from=2026-13-01',
      'to=yesterday',
      'from=2026-12-01&zone=Mars/Base',
      'from=2026-12-01&zone=%2B03:00',
      'from=2026-12-01&zone=EST',
      'zone=UTC',
    ]) {
      expect((await page(world, 'admin', 'ledger', query)).status, query).toBe(400)
    }
    expect((await page(world, 'admin', 'overrides', 'from=2026-12-01')).status).toBe(400)
    expect((await page(world, 'admin', 'reviews', 'pool=x')).status).toBe(400)
  })
})

describe("the caixa's places, month and monthly fee", () => {
  /*
   * A pelada with a fee and the pot's spending, a championship with a fee, a
   * rateio a member paid for, and the month's spending on two days.
   */
  function caixa(): Harness {
    const world = harness({ subjects: true, shared: true })
    /* Any championship will do: the prototype's, made this group's. */
    const [cup] = createSeed(new Date(start)).competitions
    if (cup === undefined) throw new Error('The seed has no championship')
    world.db.put('competitions', {
      ...cup,
      id: CompetitionId.parse('cup-1'),
      groupId: GroupId.parse(ids.group),
    })
    world.ok(
      'addCharge',
      {
        groupId: ids.group,
        reason: 'other',
        sessionId: ids.live,
        entryId: 'fee-day',
        playerId: people.dropIn,
        amount: 1500,
      },
      'admin',
    )
    world.ok(
      'addCharge',
      {
        groupId: ids.group,
        reason: 'other',
        competitionId: 'cup-1',
        entryId: 'fee-cup',
        playerId: people.member,
        amount: 4000,
      },
      'admin',
    )
    world.ok(
      'createPool',
      {
        poolId: 'pool-bbq',
        groupId: ids.group,
        name: 'Churrasco',
        members: [people.member, people.dropIn, people.monthly],
      },
      'admin',
    )
    const spend = {
      groupId: ids.group,
      amount: 3000,
      split: { method: 'equal', among: [people.member, people.dropIn] },
    }
    world.ok(
      'recordExpense',
      {
        ...spend,
        entryId: 'court',
        category: 'court',
        paidBy: 'pot',
        date: '2026-12-10',
        sessionId: ids.live,
      },
      'admin',
    )
    world.ok(
      'recordExpense',
      {
        ...spend,
        entryId: 'bbq',
        category: 'food',
        paidBy: people.monthly,
        date: '2026-12-05',
        poolId: 'pool-bbq',
      },
      'admin',
    )
    world.ok(
      'recordExpense',
      { ...spend, entryId: 'balls', category: 'equipment', paidBy: 'pot', date: '2026-11-30' },
      'admin',
    )
    return world
  }

  function money(world: Harness, as: Person, input: object = {}) {
    const answer = world.query('groupMoney', { groupId: ids.group, ...input }, as)
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return answer.body.result as {
      places?: { kind: string; id: string; spent: number; pending?: number }[]
      monthSpent?: { total: number; byCategory: { category: string; amount: number }[] }
      monthly?: { period: string; state: string }[]
      unpaidCharges: { entryId: string; competitionId?: string; sessionId?: string }[]
    }
  }

  it('answers what each place spent, and what is still missing there only to who sees everything', () => {
    const world = caixa()
    expect(money(world, 'admin').places).toEqual([
      /* The drop-in's fee and each one's half of the court. */
      { kind: 'session', id: ids.live, spent: 3000, pending: 4500 },
      { kind: 'competition', id: 'cup-1', spent: 0, pending: 4000 },
      { kind: 'pool', id: 'pool-bbq', spent: 3000, pending: 3000 },
    ])
    /*
     * The group shows its spending: a member sees what the pot paid and their
     * own share; never who has not paid.
     */
    for (const place of money(world, 'member').places ?? []) {
      expect(place.pending, place.id).toBeUndefined()
    }
    /* A guest is in none of this: no place tells them anything. */
    expect(money(world, 'guest').places).toEqual([])
    /* Paying the day's fee settles the place. */
    world.ok(
      'registerPayment',
      { ...payment('pay-day', people.dropIn, 1500), settles: 'fee-day' },
      'admin',
    )
    const day = money(world, 'admin').places?.find((place) => place.id === ids.live)
    expect(day?.pending).toBe(3000)
  })

  it("counts a month's spending on each expense's own day, the total only what the caixa paid", () => {
    const world = caixa()
    expect(money(world, 'admin', { month: '2026-12' }).monthSpent).toEqual({
      total: 3000,
      byCategory: [
        { category: 'court', amount: 3000 },
        { category: 'food', amount: 3000 },
      ],
    })
    expect(money(world, 'admin', { month: '2026-11' }).monthSpent).toEqual({
      total: 3000,
      byCategory: [{ category: 'equipment', amount: 3000 }],
    })
    expect(money(world, 'admin').monthSpent).toBeUndefined()
  })

  it("tells who manages the caixa this month's fee and the next's, charged or not, nobody else", () => {
    const world = caixa()
    expect(money(world, 'admin', { month: '2026-12' }).monthly).toEqual([
      { period: '2026-12', state: 'due' },
      { period: '2027-01', state: 'due' },
    ])
    world.ok('chargeMonthly', { groupId: ids.group, period: '2026-12' }, 'admin')
    expect(money(world, 'admin', { month: '2026-12' }).monthly).toEqual([
      { period: '2026-12', state: 'done' },
      { period: '2027-01', state: 'due' },
    ])
    expect(money(world, 'member', { month: '2026-12' }).monthly).toBeUndefined()
  })

  it('answers places, month and fee from its subjects as the whole store does', async () => {
    const world = caixa()
    const kept = world.subjectLog
    if (kept === undefined) throw new Error('This world keeps no subjects')
    const log: SubjectLog = kept
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      const input = { groupId: ids.group, month: '2026-12' }
      const now = world.now()
      const answer = await answerQueryBySubject(
        mockSubjectSource(world.db, log),
        mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
        'groupMoney',
        input,
        null,
        now,
      )
      expect({ status: answer.status, body: answer.body }, as).toEqual(
        world.query('groupMoney', input, as),
      )
    }
  })

  it("names a championship's unpaid fee by its championship", () => {
    const world = caixa()
    const cup = money(world, 'admin').unpaidCharges.find((row) => row.entryId === 'fee-cup')
    expect(cup?.competitionId).toBe('cup-1')
    expect(money(world, 'member').unpaidCharges.map((row) => row.entryId)).toEqual(['fee-cup'])
  })
})

describe("a group's championships, counted by its cups head", () => {
  const cups = cupsHead(ids.group)

  function created(world: Harness, competitionId: string, groupId?: string): void {
    /* Of no group the creator had: a group is made for it (decision 5). */
    const where =
      groupId === undefined
        ? {
            newGroup: { groupId: `${competitionId}-group`, membershipId: `${competitionId}-m` },
            address: competitionId,
          }
        : { groupId }
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId,
        name: 'Copa',
        format: 'society',
        ...where,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: [
          { teamId: `${competitionId}-a`, name: 'Um' },
          { teamId: `${competitionId}-b`, name: 'Dois' },
          { teamId: `${competitionId}-c`, name: 'Tres' },
          { teamId: `${competitionId}-d`, name: 'Quatro' },
        ],
      },
      'admin',
    )
  }

  it("moves with the group's championships, never with another group's", () => {
    const world = harness({ subjects: true })
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    expect(log.head(cups)).toBe(0)
    created(world, 'cup-group', ids.group)
    const moved = log.head(cups)
    expect(moved).toBeGreaterThan(0)
    created(world, 'cup-alone')
    expect(log.head(cups)).toBe(moved)
    expect(log.head(cupsHead('cup-alone-group'))).toBeGreaterThan(0)
  })

  it("places a game's goal in the cup and moves the hosting group's head, two steps away", () => {
    const world = harness({ subjects: true })
    created(world, 'cup-group', ids.group)
    const match = world.db
      .rows('matches')
      .find(
        (row) => row.context.kind === 'competition' && row.context.competitionId === 'cup-group',
      )
    if (match === undefined) throw new Error('The final was not scheduled')
    const goal = MatchEvent.parse({
      id: 'e-cup',
      matchId: match.id,
      at: '2026-06-02T12:00:00.000Z',
      seq: 0,
      recordedBy: people.admin,
      source: 'admin',
      status: 'official',
      type: 'goal',
      teamId: match.homeTeamId,
    })
    const lookup: SubjectLookup = {
      get: world.db.get,
      playersOfPerson: () => [],
      applicationsOfCall: () => [],
    }
    const placed = placementOf('matchEvents', goal, lookup)
    expect(placed.in).toEqual(['cup:cup-group'])
    expect(placed.moves).toEqual([cups])
    /* A ruling changes the table: it moves the head too. */
    const ruling = Ruling.parse({
      id: 'r-cup',
      competitionId: 'cup-group',
      at: '2026-06-02T12:00:00.000Z',
      by: people.admin,
      reason: 'WO',
      body: { kind: 'void', targetId: 'r-none' },
    })
    expect(placementOf('rulings', ruling, lookup).moves).toEqual([cups])
  })

  it("is no subject: not opened, signalled on its group's channel", async () => {
    const world = harness({ subjects: true })
    created(world, 'cup-group', ids.group)
    const answered = await world.backend.subjects(
      { epoch: subjectEpoch, subjects: [{ key: cups }] },
      people.admin,
    )
    const kinds = answered.status === 200 ? answered.body.subjects.map((one) => one.kind) : []
    expect(kinds).not.toContain('whole')
    expect(channelsOfSubject(cups, { get: () => undefined })).toEqual([
      { kind: 'group', id: ids.group },
    ])
  })
})

describe('group bonds by subject', () => {
  type Pair = {
    a: string
    b: string
    teammateMatches: number
    sessionsTogether: number
    invited: boolean
    vouched: boolean
    tie?: string
  }

  async function bonds(
    world: Harness,
    as: Person,
    held: string | null = null,
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      'groupBonds',
      { groupId: ids.group },
      held,
      now,
    )
  }

  function pairsOf(answer: TaggedQueryResponse): Pair[] {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return (answer.body.result as { pairs: Pair[] }).pairs
  }

  function pair(pairs: readonly Pair[], x: string, y: string): Pair | undefined {
    return pairs.find((p) => (p.a === x && p.b === y) || (p.a === y && p.b === x))
  }

  function tagOf(answer: TaggedQueryResponse): string {
    if (answer.etag === undefined) throw new Error(`untagged: ${String(answer.status)}`)
    return answer.etag
  }

  /** Tonight: a tie only the organizers know, a vouch, one game, then the day is finished. */
  function played(world: Harness): void {
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.admin, b: people.member, kind: 'together' },
      'admin',
    )
    world.ok(
      'vouchFor',
      { vouchId: 'v-bond', groupId: ids.group, playerId: people.guest },
      'member',
    )
    function side(id: string, players: string[]) {
      /* A keeper and the rest on one line. */
      return { id, lineup: { formation: [players.length - 1], slots: players, bench: [] } }
    }
    world.ok(
      'recordMatch',
      {
        matchId: 'm-bond',
        sessionId: ids.live,
        home: side('t-home', [people.member, people.monthly]),
        away: side('t-away', [people.hired, people.dropIn]),
        at: world.now().toISOString(),
        keepAsTeams: true,
        goals: [],
      },
      'admin',
    )
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
  }

  it("answers a group's bonds from its subjects as the whole store does, for every reader", async () => {
    const world = harness({ subjects: true, shared: true })
    played(world)
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      const answer = await bonds(world, as)
      const fromStore = world.query('groupBonds', { groupId: ids.group }, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
    expect((await bonds(world, 'outsider')).status).toBe(404)
    /* Not an empty answer agreeing with an empty one: the game, the day and the vouch count. */
    const seen = pairsOf(await bonds(world, 'member'))
    expect(pair(seen, people.member, people.monthly)).toMatchObject({
      teammateMatches: 1,
      sessionsTogether: 1,
    })
    expect(pair(seen, people.member, people.hired)).toMatchObject({
      teammateMatches: 0,
      sessionsTogether: 1,
    })
    expect(pair(seen, people.member, people.guest)?.vouched).toBe(true)
    /* The days counted are named, so a screen adds only the others (a day being played). */
    const counted = await bonds(world, 'member')
    if (counted.status !== 200 || !('result' in counted.body)) throw new Error('no answer')
    const { sessionIds } = counted.body.result as { sessionIds: string[] }
    expect(sessionIds).toContain(ids.live)
    expect(sessionIds).not.toContain(ids.ahead)
  })

  it('tells a tie only to whom may see ties: a pair known by its tie alone is not there for the rest', async () => {
    const world = harness({ subjects: true, shared: true })
    played(world)
    /* A tie on a pair that also played on one side: the pair stays for everyone, its tie does not. */
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.member, b: people.monthly, kind: 'apart' },
      'admin',
    )
    expect(pair(pairsOf(await bonds(world, 'admin')), people.member, people.monthly)).toMatchObject(
      { teammateMatches: 1, tie: 'apart' },
    )
    const forMember = pair(pairsOf(await bonds(world, 'member')), people.member, people.monthly)
    expect(forMember).toMatchObject({ teammateMatches: 1, sessionsTogether: 1 })
    expect(forMember !== undefined && 'tie' in forMember).toBe(false)
    /* The admin did not come: between them and the member there is only the tie. */
    expect(pair(pairsOf(await bonds(world, 'admin')), people.admin, people.member)?.tie).toBe(
      'together',
    )
    for (const as of ['member', 'dropIn', 'guest'] as const) {
      const pairs = pairsOf(await bonds(world, as))
      expect(pair(pairs, people.admin, people.member), as).toBeUndefined()
      expect(
        pairs.some((p) => 'tie' in p),
        as,
      ).toBe(false)
    }
  })

  it("moves a group's bonds when a day finishes or a tie is set, not on another day's answers", async () => {
    const world = harness({ subjects: true, shared: true })
    const before = tagOf(await bonds(world, 'admin'))
    expect((await bonds(world, 'admin', before)).status).toBe(304)
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-b', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await bonds(world, 'admin', before)).status).toBe(304)
    played(world)
    const after = await bonds(world, 'admin', before)
    expect(after.status).toBe(200)
    world.ok(
      'setTie',
      { groupId: ids.group, a: people.member, b: people.hired, kind: 'apart' },
      'admin',
    )
    const tied = await bonds(world, 'admin', tagOf(after))
    expect(tied.status).toBe(200)
    expect(pair(pairsOf(tied), people.member, people.hired)?.tie).toBe('apart')
  })
})

describe('what the poll tells', () => {
  const ahead = `day:${ids.ahead}`

  function told(world: Harness, since: number, as: Person | null): string[] | undefined {
    const answered = world.backend.movedSince(since, as === null ? null : people[as])
    return answered?.moved?.map((one) => one.subject)
  }

  function cupCreated(world: Harness, competitionId: string): void {
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId,
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({
          teamId: `${competitionId}-${letter}`,
          name: letter,
        })),
      },
      'admin',
    )
  }

  it("tells a day's change to its group and to nobody else", () => {
    const world = harness({ subjects: true })
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const since = log.seq()
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-told', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect(told(world, since, 'admin')).toContain(ahead)
    expect(told(world, since, 'member')).toContain(ahead)
    for (const as of ['outsider', 'otherAdmin'] as const) {
      expect(told(world, since, as), as).toEqual([])
    }
    /* A visitor hears of no subject; asking from the head hears nothing new. */
    expect(told(world, since, null)).toEqual([])
    expect(told(world, log.seq(), 'member')).toEqual([])
  })

  it('tells the version a held subject must reach, and nothing after the head it names', () => {
    const world = harness({ subjects: true })
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const since = log.seq()
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-v', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    const answered = world.backend.movedSince(since, people.member)
    expect(answered?.moved?.find((one) => one.subject === ahead)?.version).toBe(log.head(ahead))
    expect(answered?.seq).toBe(log.seq())
    /* A cursor from a store that was started again: everything held may have moved. */
    const replaced = world.backend.movedSince(log.seq() + 5, people.member)
    expect(replaced?.everything).toBe(true)
    expect(replaced?.moved).toBeUndefined()
  })

  it("tells a group's championship games through its cups head, to its members only", () => {
    const world = harness({ subjects: true })
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const since = log.seq()
    cupCreated(world, 'cup-told')
    const cups = cupsHead(ids.group)
    expect(channelsOfSubject(cups, { get: () => undefined })).toEqual([
      { kind: 'group', id: ids.group },
    ])
    expect(told(world, since, 'member')).toEqual(expect.arrayContaining([cups, 'cup:cup-told']))
    expect(told(world, since, 'otherAdmin')).toEqual([])
  })

  it('tells someone hired for a day of that day, and of nothing else of its group', () => {
    const world = harness({ subjects: true, shared: true })
    world.db.put(
      'openCalls',
      OpenCall.parse({
        id: 'call-told',
        groupId: ids.group,
        policy: { kind: 'open' },
        status: 'filled',
        openedAt: '2026-12-09T12:00:00.000Z',
        spots: 1,
        kind: 'session',
        sessionId: ids.ahead,
        role: 'outfield',
        applications: [
          { playerId: people.outsider, status: 'accepted', at: '2026-12-09T12:30:00.000Z' },
        ],
      }),
    )
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const since = log.seq()
    world.ok(
      'answerSession',
      {
        attendanceId: 'a-ahead-hired',
        sessionId: ids.ahead,
        playerId: people.member,
        answer: 'in',
      },
      'member',
    )
    const heard = told(world, since, 'outsider') ?? []
    expect(heard).toContain(ahead)
    expect(heard.filter((subject) => subject !== ahead)).toEqual([])
    /* The group's championship, in the same turn, reaches its members and not them. */
    cupCreated(world, 'cup-hired')
    expect(told(world, since, 'outsider')).toEqual([ahead])
    expect(told(world, since, 'member')).toEqual(
      expect.arrayContaining([ahead, cupsHead(ids.group), 'cup:cup-hired']),
    )
  })
})

describe('the public channel and the personal one (E1)', () => {
  const cup = 'cup-public'
  const shown = publicHead(cup)

  function told(
    world: Harness,
    since: number,
    as: Person | null,
    asked: { publicAt?: string; feed?: number } = {},
  ): string[] {
    const answered = world.backend.movedSince(since, as === null ? null : people[as], {
      feed: 2,
      ...asked,
    })
    return answered?.moved?.map((one) => one.subject) ?? []
  }

  function cupCreated(world: Harness, competitionId: string): void {
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId,
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({
          teamId: `${competitionId}-${letter}`,
          name: letter,
        })),
      },
      'admin',
    )
    /* People on every team, so its games may start. */
    const created = world.db.get('competitions', competitionId)
    if (created === undefined) throw new Error('The championship was not created')
    const squads = [
      [people.member, people.monthly],
      [people.hired, people.dropIn],
      [people.guest, people.teen],
      [people.admin],
    ]
    const filled = created.teams.map((team, index) => {
      const squad = (squads[index] ?? []).map((id) => PlayerId.parse(id))
      const slots = team.lineup.slots.map((slot, at) => squad[at] ?? slot)
      return { ...team, lineup: { ...team.lineup, slots } }
    })
    world.ok(
      'changeCompetitionTeams',
      { competitionId, changes: teamChanges(created.teams, filled) },
      'admin',
    )
  }

  function firstGame(world: Harness, competitionId: string): { id: string; homeTeamId: string } {
    const game = world.db
      .rows('matches')
      .find(
        (row) => row.context.kind === 'competition' && row.context.competitionId === competitionId,
      )
    if (game === undefined) throw new Error(`No game in ${competitionId}`)
    return { id: game.id, homeTeamId: game.homeTeamId }
  }

  /** What a visitor to the championship's page reads of its own rows, as text to compare. */
  function page(world: Harness, address: string): string {
    function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
      return visibleRows(world.db, name)
    }
    return JSON.stringify(
      (['competitions', 'matches', 'matchEvents', 'rulings'] as const).map((resource) =>
        publicRows(visible, address, resource),
      ),
    )
  }

  function head(world: Harness, key: string): number {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    return log.head(key)
  }

  it("moves a championship's public head exactly when its public page changes", () => {
    const world = harness({ subjects: true })
    cupCreated(world, cup)
    cupCreated(world, 'cup-hidden')
    const game = firstGame(world, cup)
    const hidden = firstGame(world, 'cup-hidden')
    const at = world.now().toISOString()
    const steps: [string, Parameters<Harness['ok']>[0], object][] = [
      ['a game started before publishing', 'startMatch', { matchId: game.id, at }],
      ['publishing', 'setCompetitionAddress', { competitionId: cup, slug: 'copa-publica' }],
      [
        'a goal',
        'recordGoal',
        { eventId: 'e-public', matchId: game.id, at, seq: 0, teamId: game.homeTeamId },
      ],
      [
        'a call for one of its teams',
        'openCall',
        {
          kind: 'competitionTeam',
          callId: 'call-cup-team',
          groupId: ids.group,
          competitionId: cup,
          teamId: `${cup}-a`,
          role: 'outfield',
          spots: 1,
          policy: { kind: 'open' },
        },
      ],
      ['an unpublished championship game', 'startMatch', { matchId: hidden.id, at }],
      [
        "an unpublished championship's goal",
        'recordGoal',
        { eventId: 'e-hidden', matchId: hidden.id, at, seq: 0, teamId: hidden.homeTeamId },
      ],
      [
        'a day answered',
        'answerSession',
        { attendanceId: 'a-public', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      ],
      ['the game finished', 'finishMatch', { matchId: game.id, at }],
      ['unpublishing', 'setCompetitionAddress', { competitionId: cup, slug: null }],
      [
        'its description once unpublished',
        'setCompetitionDescription',
        { competitionId: cup, description: 'Agora sem endereço' },
      ],
    ]
    const moved: string[] = []
    for (const [what, name, input] of steps) {
      /* By its id: the page as it was, published or not, whatever its address. */
      const before = page(world, cup)
      const was = head(world, shown)
      /* The day is a member's to answer; the championship, its organizer's. */
      world.ok(name, input, name === 'answerSession' ? 'member' : 'admin')
      expect(head(world, shown) > was, what).toBe(page(world, cup) !== before)
      if (head(world, shown) > was) moved.push(what)
    }
    expect(moved).toEqual(['publishing', 'a goal', 'the game finished', 'unpublishing'])
  })

  it('tells a visitor on the page its goal, and nothing else', () => {
    const world = harness({ subjects: true })
    cupCreated(world, cup)
    const game = firstGame(world, cup)
    const at = world.now().toISOString()
    world.ok('startMatch', { matchId: game.id, at }, 'admin')
    const unpublished = world.subjectLog?.seq() ?? 0
    world.ok(
      'recordGoal',
      { eventId: 'e-before', matchId: game.id, at, seq: 0, teamId: game.homeTeamId },
      'admin',
    )
    /* Not published: its id answers as an unknown address does. */
    expect(told(world, unpublished, null, { publicAt: cup })).toEqual([])
    expect(told(world, unpublished, null, { publicAt: 'no-such-page' })).toEqual([])
    world.ok('setCompetitionAddress', { competitionId: cup, slug: 'copa-publica' }, 'admin')
    const since = world.subjectLog?.seq() ?? 0
    world.ok(
      'recordGoal',
      { eventId: 'e-after', matchId: game.id, at, seq: 1, teamId: game.homeTeamId },
      'admin',
    )
    for (const address of ['copa-publica', cup]) {
      expect(told(world, since, null, { publicAt: address }), address).toEqual([shown])
    }
    /* Someone signed in on the page hears it beside their own; off the page, not at all. */
    expect(told(world, since, 'outsider', { publicAt: 'copa-publica' })).toEqual([shown])
    expect(told(world, since, 'member', { publicAt: 'copa-publica' })).toContain(shown)
    expect(told(world, since, 'member')).not.toContain(shown)
    expect(told(world, since, null)).toEqual([])
    /* A build from before the public channel never gets a key it cannot read. */
    expect(told(world, since, null, { publicAt: 'copa-publica', feed: 1 })).toEqual([])
    /* The public channel carries its head and nothing else. */
    expect(channelsOfSubject(shown, { get: () => undefined })).toEqual([
      { kind: 'public', id: cup },
    ])
    for (const key of [subjectKey('cup', cup), cupsHead(ids.group)]) {
      const channels = channelsOfSubject(key, { get: world.db.get })
      expect(
        channels.some((channel) => channel.kind === 'public'),
        key,
      ).toBe(false)
    }
  })

  it("answers a championship's page with what a visitor reads there, the same to everyone", async () => {
    const world = harness({ subjects: true })
    cupCreated(world, cup)
    const page = { address: 'copa-publica' }
    /* Not published: refused as an unknown address is, to members too. */
    for (const as of ['admin', 'member', 'outsider', null] as const) {
      expect(world.query('championshipPage', page, as).status).toBe(404)
      expect(world.query('championshipPage', { address: cup }, as).status).toBe(404)
    }
    world.ok('setCompetitionAddress', { competitionId: cup, slug: 'copa-publica' }, 'admin')
    function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
      return visibleRows(world.db, name)
    }
    const expected = {
      competitionId: cup,
      rows: Object.fromEntries(
        publicResources.map((name) => [name, publicRows(visible, 'copa-publica', name)]),
      ),
    }
    const answers = (['admin', 'member', 'outsider', null] as const).map((as) =>
      world.query('championshipPage', page, as),
    )
    for (const answer of answers)
      expect(answer).toEqual({ status: 200, body: { result: expected } })
    /* By its id too; its players by name only. */
    expect(world.query('championshipPage', { address: cup }, null)).toEqual(answers[0])
    const players = publicRows(visible, 'copa-publica', 'players')
    expect(players).not.toHaveLength(0)
    for (const player of players) {
      expect(Object.keys(player as object).sort()).toEqual(
        expect.arrayContaining(['ageBand', 'firstName', 'id']),
      )
      expect(player).toMatchObject({ ageBand: 'withheld' })
      expect(player).not.toHaveProperty('personId')
    }
    /* Tagged by its content: the same tag to everyone, `304` while it holds, a new one after a goal. */
    const [first] = answers
    if (first === undefined) throw new Error('No answer')
    const tagged = await contentTagged('championshipPage', first, null)
    expect(tagged).toMatchObject({ status: 200, reads: [publicHead(cup)] })
    const etag = tagged.etag ?? ''
    for (const answer of answers) {
      expect(await contentTagged('championshipPage', answer, etag)).toMatchObject({ status: 304 })
    }
    const game = firstGame(world, cup)
    const at = world.now().toISOString()
    world.ok('startMatch', { matchId: game.id, at }, 'admin')
    const moved = await contentTagged(
      'championshipPage',
      world.query('championshipPage', page, null),
      etag,
    )
    expect(moved.status).toBe(200)
    expect(moved.etag).not.toBe(etag)
    /* Any other query goes untagged as before. */
    expect(
      await contentTagged('whoAmI', world.query('whoAmI', {}, 'member'), null),
    ).not.toHaveProperty('etag')
  })

  it('tells someone of their own application on their own channel, and nobody else', () => {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'openCall',
      {
        kind: 'session',
        callId: 'call-e1',
        groupId: ids.group,
        sessionId: ids.ahead,
        role: 'outfield',
        spots: 1,
        policy: { kind: 'open' },
      },
      'admin',
    )
    const since = world.subjectLog?.seq() ?? 0
    world.ok('applyToCall', { callId: 'call-e1' }, 'outsider')
    const theirs = callsHead(people.outsider)
    expect(told(world, since, 'outsider')).toEqual([theirs])
    expect(channelsOfSubject(theirs, { get: () => undefined })).toEqual([
      { kind: 'person', id: people.outsider },
    ])
    for (const as of ['admin', 'member', 'otherAdmin'] as const) {
      expect(told(world, since, as), as).not.toContain(theirs)
    }
    expect(told(world, since, 'outsider', { feed: 1 })).toEqual([])
    /* Hired: told again. */
    const hired = world.subjectLog?.seq() ?? 0
    world.ok(
      'decideApplication',
      {
        callId: 'call-e1',
        playerId: people.outsider,
        decision: 'accepted',
        attendanceId: 'a-e1',
        membershipId: 'm-e1',
        teamId: 't-e1',
      },
      'admin',
    )
    expect(told(world, hired, 'outsider')).toContain(theirs)
  })

  it("tells a Player's application to the Person behind it, whatever the Player's id", () => {
    const world = harness({ subjects: true, shared: true })
    /* In Domingo the member is a Player derived from his Person's id. */
    const there = PlayerId.parse(`${people.member}~${ids.otherGroup}`)
    expect(world.db.get('players', there)?.personId).toBe(people.member)
    const call = OpenCall.parse({
      id: 'call-there',
      groupId: ids.otherGroup,
      policy: { kind: 'open' },
      status: 'open',
      openedAt: '2026-12-09T12:00:00.000Z',
      spots: 1,
      kind: 'session',
      sessionId: ids.otherLive,
      role: 'outfield',
      applications: [{ playerId: there, status: 'invited', at: '2026-12-09T12:30:00.000Z' }],
    })
    const lookup: SubjectLookup = {
      get: world.db.get,
      playersOfPerson: () => [],
      applicationsOfCall: () => [],
    }
    expect(placementOf('openCalls', call, lookup).moves).toEqual([callsHead(people.member)])
  })
})

describe('group facts by subject', () => {
  type Facts = {
    next: string | null
    days: {
      session: { id: string }
      players: string[]
      goals: number
      detail: string
      mvp?: string
    }[]
    championships: {
      competitionId: string
      games: number
      played: number
      goals?: number
      champion?: string
    }[]
  }

  async function facts(
    world: Harness,
    as: Person,
    held: string | null = null,
    page: { limit?: number; before?: string } = {},
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      'groupFacts',
      { groupId: ids.group, ...page },
      held,
      now,
    )
  }

  function factsOf(answer: TaggedQueryResponse): Facts {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return answer.body.result as Facts
  }

  function tagOf(answer: TaggedQueryResponse): string {
    if (answer.etag === undefined) throw new Error(`untagged: ${String(answer.status)}`)
    return answer.etag
  }

  /** Tonight's tally, the day finished and its best voted; a knockout of four with one semi played, 1-0. */
  function played(world: Harness): void {
    world.ok(
      'saveTally',
      {
        tallyId: 'tally-facts',
        sessionId: ids.live,
        at: world.now().toISOString(),
        seq: 0,
        totalGoals: 2,
        scorers: [{ playerId: people.member, goals: 2 }],
      },
      'admin',
    )
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-1', courtEntryId: 'court-1' },
      'admin',
    )
    /* Two ballots for the best of the day, then the poll closed (no command closes one: time does). */
    for (const voter of ['member', 'hired'] as const) {
      world.ok(
        'submitBallot',
        { sessionId: ids.live, pollId: 'poll-1', ranking: [people.monthly] },
        voter,
      )
    }
    const poll = heldPoll(world.db, 'poll-1')
    if (poll === undefined) throw new Error('The day has no poll')
    world.db.put('polls', { ...poll, status: 'closed' })
    const names: StageNames = {
      league: 'Liga',
      groups: 'Grupos',
      knockout: 'Mata-mata',
      playoff: 'Play-off',
      final: 'Final',
      swiss: 'Suico',
      doubleElimination: 'Dupla',
    }
    const fit = presetFor('knockout', 4, names)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-facts',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((t) => ({ teamId: `cup-facts-${t}`, name: t })),
      },
      'admin',
    )
    const game = world.db
      .rows('matches')
      .find(
        (row) => row.context.kind === 'competition' && row.context.competitionId === 'cup-facts',
      )
    if (game === undefined) throw new Error('No semi-final was drawn')
    /* Two players on each side of that game, as an organizer fills the teams. */
    const cup = world.db.get('competitions', 'cup-facts')
    if (cup === undefined) throw new Error('The championship was not created')
    const squads = [
      [people.member, people.monthly],
      [people.hired, people.dropIn],
      [people.guest, people.teen],
      [people.admin],
    ]
    const sides = new Map<string, PlayerId[]>(
      cup.teams.map((team, index) => [
        team.id,
        (squads[index] ?? []).map((id) => PlayerId.parse(id)),
      ]),
    )
    /* The championship's size stays: the first places are filled, the rest left open. */
    const filled = cup.teams.map((team) => {
      const squad = sides.get(team.id)
      if (squad === undefined) return team
      const slots = team.lineup.slots.map((slot, index) => squad[index] ?? slot)
      return { ...team, lineup: { ...team.lineup, slots } }
    })
    world.ok(
      'changeCompetitionTeams',
      { competitionId: cup.id, changes: teamChanges(cup.teams, filled) },
      'admin',
    )
    win(world, game.id)
  }

  /** A game started, won 1-0 by its home side, and finished. */
  function win(world: Harness, matchId: string): void {
    const game = world.db.get('matches', matchId)
    if (game === undefined) throw new Error(`No game ${matchId}`)
    const at = world.now().toISOString()
    world.ok('startMatch', { matchId, at }, 'admin')
    world.ok(
      'recordGoal',
      { eventId: `e-goal-${matchId}`, matchId, at, seq: 0, teamId: game.homeTeamId },
      'admin',
    )
    world.ok('finishMatch', { matchId, at }, 'admin')
  }

  /** The games of the championship still to play: a round's games exist once their sides are known. */
  function ready(world: Harness): string[] {
    return world.db
      .rows('matches')
      .filter(
        (row) =>
          row.context.kind === 'competition' &&
          row.context.competitionId === 'cup-facts' &&
          row.status === 'scheduled',
      )
      .map((row) => row.id)
  }

  it("answers a group's facts from its subjects as the whole store does, for every reader", async () => {
    const world = harness({ subjects: true, shared: true })
    played(world)
    for (const as of ['admin', 'member', 'dropIn', 'guest', 'outsider'] as const) {
      const answer = await facts(world, as)
      const fromStore = world.query('groupFacts', { groupId: ids.group }, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
    expect((await facts(world, 'outsider')).status).toBe(404)
    /* Not empty agreeing with empty: the finished day and the championship's played game count. */
    const seen = factsOf(await facts(world, 'member'))
    expect(seen.days.map((day) => day.session.id)).toEqual([ids.live])
    expect(seen.days[0]?.goals).toBe(2)
    expect(seen.days[0]?.players).toContain(people.member)
    expect(seen.days[0]?.players).not.toContain(people.admin)
    expect(seen.days[0]?.mvp).toBe(people.monthly)
    expect(seen.championships).toHaveLength(1)
    expect(seen.championships[0]).toMatchObject({
      competitionId: 'cup-facts',
      played: 1,
      goals: 1,
    })
  })

  it("names a decided championship's champion from the slice as the whole store does", async () => {
    const world = harness({ subjects: true, shared: true })
    played(world)
    /* The other semi, then the final it makes. */
    for (let round = 0; round < 3; round += 1) for (const id of ready(world)) win(world, id)
    expect(world.db.get('competitions', 'cup-facts')?.status).toBe('finished')
    for (const as of ['admin', 'member', 'guest'] as const) {
      const answer = await facts(world, as)
      const fromStore = world.query('groupFacts', { groupId: ids.group }, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
    const champion = factsOf(await facts(world, 'member')).championships[0]?.champion
    expect(champion).toMatch(/^cup-facts-/)
  })

  it('pages older days by a history cursor: every day once, the championships on the first page, a forged cursor refused', async () => {
    const world = harness({ subjects: true, shared: true })
    played(world)
    /* Older finished days, two of them at the same hour: the id breaks the tie. */
    const base = world.db.get('sessions', ids.live)
    if (base === undefined) throw new Error('No live session')
    for (const [id, startsAt] of [
      ['session-old-a', '2026-11-03T22:00:00.000Z'],
      ['session-old-b', '2026-11-03T22:00:00.000Z'],
      ['session-old-c', '2026-10-27T22:00:00.000Z'],
    ] as const) {
      world.db.put('sessions', {
        ...base,
        id: SessionId.parse(id),
        startsAt: Instant.parse(startsAt),
        status: 'finished',
      })
    }
    const whole = factsOf(await facts(world, 'member', null, { limit: 100 }))
    expect(whole.next).toBeNull()
    expect(whole.days.map((day) => day.session.id)).toEqual([
      ids.live,
      'session-old-a',
      'session-old-b',
      'session-old-c',
    ])
    const seen: string[] = []
    let before: string | undefined
    let pages = 0
    for (;;) {
      const answer = await facts(world, 'member', null, { limit: 1, ...(before ? { before } : {}) })
      const page = factsOf(answer)
      /* The slice agrees with the whole store, page by page. */
      const fromStore = world.query(
        'groupFacts',
        { groupId: ids.group, limit: 1, ...(before ? { before } : {}) },
        'member',
      )
      expect({ status: answer.status, body: answer.body }).toEqual(fromStore)
      expect(page.championships).toHaveLength(pages === 0 ? 1 : 0)
      seen.push(...page.days.map((day) => day.session.id))
      pages += 1
      if (page.next === null) break
      /* A page holds its own tag: held, it is not sent again. */
      expect(
        (await facts(world, 'member', tagOf(answer), { limit: 1, ...(before ? { before } : {}) }))
          .status,
      ).toBe(304)
      before = page.next
    }
    expect(seen).toEqual(whole.days.map((day) => day.session.id))
    expect(pages).toBe(4)
    for (const forged of ['nope', JSON.stringify({ at: '' }), JSON.stringify({ key: 'x' })]) {
      expect(
        world.query('groupFacts', { groupId: ids.group, before: forged }, 'member').status,
      ).toBe(400)
    }
  })

  it("moves a group's facts with a finished day and a championship's games and rulings, not another day's answers", async () => {
    const world = harness({ subjects: true, shared: true })
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const before = tagOf(await facts(world, 'admin'))
    expect((await facts(world, 'admin', before)).status).toBe(304)
    world.ok(
      'answerSession',
      {
        attendanceId: 'a-ahead-facts',
        sessionId: ids.ahead,
        playerId: people.member,
        answer: 'in',
      },
      'member',
    )
    expect((await facts(world, 'admin', before)).status).toBe(304)
    played(world)
    const after = await facts(world, 'admin', before)
    expect(after.status).toBe(200)
    /* A ruling decides as much as a game: it moves the cups head, so the facts. */
    const head = log.head(cupsHead(ids.group))
    world.ok(
      'issueRuling',
      {
        rulingId: 'ruling-facts',
        competitionId: 'cup-facts',
        reason: 'Desistiu',
        body: { kind: 'withdrawal', teamId: 'cup-facts-d', rule: 'walkover' },
      },
      'admin',
    )
    expect(log.head(cupsHead(ids.group))).toBeGreaterThan(head)
    expect((await facts(world, 'admin', tagOf(after))).status).toBe(200)
  })
})

describe('a day poll closes by itself (C25.15)', () => {
  /* Tonight's day starts at 22:00 and says no duration: it ends at its start, its poll closes 48 hours on. */
  const deadline = '2026-12-12T22:00:00.000Z'
  const justBefore = '2026-12-12T21:59:00.000Z'

  /** Tonight finished as it ends, and two ballots naming the monthly member the best of the day. */
  /**
   * A championship of the group whose champion was known 7 days before the
   * poll's deadline: its awards' vote runs out with the poll (C30.6).
   */
  function finishedCup(world: Harness): void {
    const fit = presetFor('league', 4, stageNames)
    if (!fit.fits) throw new Error('A league of four fits')
    const cup: Competition = {
      ...trialCompetition(fit.stages, 4),
      id: CompetitionId.parse('cup-vote'),
      name: 'Copa do voto',
      groupId: GroupId.parse(ids.group),
      status: 'finished',
      finishedAt: Instant.parse('2026-12-05T22:00:00.000Z'),
    }
    world.db.put('competitions', cup)
    world.db.commit()
  }

  function voted() {
    const world = harness({ subjects: true, shared: true })
    world.at('2026-12-10T22:00:00.000Z')
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-z', courtEntryId: 'court-z' },
      'admin',
    )
    for (const voter of ['member', 'hired'] as const) {
      world.ok(
        'submitBallot',
        { sessionId: ids.live, pollId: 'poll-z', ranking: [people.monthly] },
        voter,
      )
    }
    return world
  }

  async function stats(world: Harness, held: string | null = null) {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people.admin, Instant.parse(world.now().toISOString())),
      'groupStats',
      { groupId: ids.group, detail: 'players' },
      held,
      world.now(),
    )
  }

  function crownsOf(answer: TaggedQueryResponse): number | undefined {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    const { stats: counted } = queries.groupStats.output.parse(answer.body.result)
    return counted.players.find((row) => row.playerId === people.monthly)?.crowns
  }

  it('lets only an organizer close it early, and then nobody votes', () => {
    const world = voted()
    for (const as of ['member', 'guest', 'dropIn', 'outsider', 'otherAdmin'] as const) {
      world.refused('closePoll', { pollId: 'poll-z' }, as, 'forbidden')
    }
    world.ok('closePoll', { pollId: 'poll-z' }, 'admin')
    expect(heldPoll(world.db, 'poll-z')?.status).toBe('closed')
    /* Closing it again changes nothing. */
    const before = world.snapshot()
    world.ok('closePoll', { pollId: 'poll-z' }, 'admin')
    expect(world.snapshot()).toBe(before)
    world.refused(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.member] },
      'monthly',
      'conflict',
    )
  })

  it('takes votes until its deadline and none from then, closed in the row or not', () => {
    const world = voted()
    world.at(justBefore)
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.monthly] },
      'dropIn',
    )
    world.at(deadline)
    expect(heldPoll(world.db, 'poll-z')?.status).toBe('open')
    world.refused(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.member] },
      'monthly',
      'conflict',
    )
  })

  it('closes when its deadline passes, so a held answer moves with no command sent', async () => {
    const world = voted()
    const held = await stats(world)
    expect(crownsOf(held)).toBe(0)
    const tag = held.etag ?? null
    world.at(justBefore)
    expect(world.backend.closeDuePolls(people.admin)).toBe(0)
    expect((await stats(world, tag)).status).toBe(304)
    world.at(deadline)
    expect(world.backend.closeDuePolls(people.admin)).toBe(1)
    expect(heldPoll(world.db, 'poll-z')?.status).toBe('closed')
    const moved = await stats(world, tag)
    expect(moved.status).toBe(200)
    expect(crownsOf(moved)).toBe(1)
    /* Closed once: nothing more to write, and the new answer holds. */
    expect(world.backend.closeDuePolls(people.admin)).toBe(0)
    expect((await stats(world, moved.etag ?? null)).status).toBe(304)
    /* What the subjects answer is what the whole store answers. */
    expect({ status: moved.status, body: moved.body }).toEqual(
      world.query('groupStats', { groupId: ids.group, detail: 'players' }, 'admin'),
    )
  })

  it("closes on a request only in its reader's groups, once, whoever comes second writing nothing", () => {
    const world = voted()
    world.at(deadline)
    /* Nobody signed in, someone in no group of ours, another group's organizer: no write. */
    const untouched = world.snapshot()
    expect(world.backend.closeDuePolls(null)).toBe(0)
    for (const as of ['outsider', 'otherAdmin'] as const) {
      expect(world.backend.closeDuePolls(people[as]), as).toBe(0)
    }
    expect(world.snapshot()).toBe(untouched)
    expect(heldPoll(world.db, 'poll-z')?.status).toBe('open')
    /* A member of the group closes it; the next request, racing or not, finds it closed and writes nothing. */
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    const closed = world.snapshot()
    expect(world.backend.closeDuePolls(people.admin)).toBe(0)
    expect(world.backend.closeDuePolls(people.member)).toBe(0)
    expect(world.snapshot()).toBe(closed)
  })

  it('closes over what a scoped close reads exactly what it closes over the whole store', () => {
    /* The API reads only the open polls of the reader's groups and their days (`closeReads`). */
    const world = voted()
    finishedCup(world)
    for (const at of [justBefore, deadline]) {
      world.at(at)
      const instant = Instant.parse(at)
      for (const as of Object.keys(people) as Person[]) {
        const scope = { groups: readerOf(world.db, people[as]).groups }
        const read = closeReads(world.db, scope.groups)
        const part = rowsDb(
          [
            ...read.polls.map((row) => ({ resource: 'polls' as const, row })),
            ...read.sessions.map((row) => ({ resource: 'sessions' as const, row })),
            ...read.competitions.map((row) => ({ resource: 'competitions' as const, row })),
          ],
          [],
        )
        expect(duePollIds(part, instant, scope), `${as} at ${at}`).toEqual(
          duePollIds(world.db, instant, scope),
        )
        expect(dueVoteIds(part, instant, scope), `${as} at ${at}`).toEqual(
          dueVoteIds(world.db, instant, scope),
        )
      }
    }
    expect(duePollIds(world.db, Instant.parse(deadline), { groups: new Set([ids.group]) })).toEqual(
      ['poll-z'],
    )
    expect(dueVoteIds(world.db, Instant.parse(deadline), { groups: new Set([ids.group]) })).toEqual(
      ['cup-vote'],
    )
  })

  it("closes a championship's awards' vote at its days' end, so a device holding the cup learns it", async () => {
    const world = harness({ subjects: true, shared: true })
    finishedCup(world)
    world.at(justBefore)
    const held = await whole(world, 'member', 'cup:cup-vote')
    expect(world.backend.closeDuePolls(people.member)).toBe(0)
    const quiet = (
      await read(world, 'member', [
        { key: 'cup:cup-vote', since: held.version, access: held.access },
      ])
    ).subjects[0]
    expect(quiet?.kind === 'since' ? Object.keys(quiet.changed) : quiet?.kind).toEqual([])
    world.at(deadline)
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    const moved = (
      await read(world, 'member', [
        { key: 'cup:cup-vote', since: held.version, access: held.access },
      ])
    ).subjects[0]
    if (moved?.kind !== 'since') throw new Error(String(moved?.kind))
    expect(
      moved.changed.competitions?.map((row) => (row as { voteClosedAt?: string }).voteClosedAt),
    ).toEqual([deadline])
  })

  it("closes a poll with a stored deadline at it, not at the day's", () => {
    const world = voted()
    const poll = heldPoll(world.db, 'poll-z')
    if (poll === undefined) throw new Error('The day has no poll')
    /* As a later release stores it: finished on the 13th, 48 hours on. */
    world.db.put('polls', { ...poll, closesAt: Instant.parse('2026-12-15T10:00:00.000Z') })
    world.at(deadline)
    expect(world.backend.closeDuePolls(people.member)).toBe(0)
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.monthly] },
      'dropIn',
    )
    world.at('2026-12-15T10:00:00.000Z')
    world.refused(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.member] },
      'monthly',
      'conflict',
    )
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
  })

  it('refuses a best-goal vote past the deadline too', () => {
    const world = voted()
    world.db.put(
      'polls',
      Poll.parse({
        id: 'poll-goal',
        sessionId: ids.live,
        kind: 'bestGoal',
        status: 'open',
        votes: [],
      }),
    )
    world.at(justBefore)
    world.ok('castVote', { pollId: 'poll-goal', choiceId: people.monthly }, 'member')
    world.at(deadline)
    world.refused('castVote', { pollId: 'poll-goal', choiceId: people.admin }, 'member', 'conflict')
    /* Both of the day's polls close together. */
    expect(world.backend.closeDuePolls(people.admin)).toBe(2)
  })

  it("moves an open poll's deadline with the day's times, and never reopens a closed one", () => {
    const world = voted()
    /* A poll opened before deadlines were stored: its deadline is its day's. */
    const opened = heldPoll(world.db, 'poll-z')
    if (opened === undefined) throw new Error('The day has no poll')
    world.db.put('polls', { ...opened, closesAt: undefined })
    /* Two hours long: it ends at midnight, so its poll closes two hours later than before. */
    world.ok(
      'setSessionTiming',
      {
        sessionId: ids.live,
        before: { startsAt: '2026-12-10T22:00:00.000Z', durationMinutes: null },
        after: { startsAt: '2026-12-10T22:00:00.000Z', durationMinutes: 120 },
      },
      'admin',
    )
    world.at('2026-12-12T23:00:00.000Z')
    expect(world.backend.closeDuePolls(people.admin)).toBe(0)
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.monthly] },
      'dropIn',
    )
    world.at('2026-12-13T00:00:00.000Z')
    expect(world.backend.closeDuePolls(people.admin)).toBe(1)
    /* Pushed later again, the closed poll stays closed. */
    world.ok(
      'setSessionTiming',
      {
        sessionId: ids.live,
        before: { startsAt: '2026-12-10T22:00:00.000Z', durationMinutes: 120 },
        after: { startsAt: '2026-12-11T22:00:00.000Z', durationMinutes: 120 },
      },
      'admin',
    )
    expect(heldPoll(world.db, 'poll-z')?.status).toBe('closed')
    world.refused(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-z', ranking: [people.member] },
      'monthly',
      'conflict',
    )
  })

  it('gives a day finished 3 days late its 48 hours from the finish', () => {
    const world = harness({ subjects: true, shared: true })
    world.at('2026-12-13T22:00:00.000Z')
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-late', courtEntryId: 'court-late' },
      'admin',
    )
    const poll = heldPoll(world.db, 'poll-late')
    expect(poll?.status).toBe('open')
    expect(poll?.closesAt).toBe('2026-12-15T22:00:00.000Z')
    world.at('2026-12-15T21:59:00.000Z')
    expect(world.backend.closeDuePolls(people.member)).toBe(0)
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-late', ranking: [people.monthly] },
      'member',
    )
    world.at('2026-12-15T22:00:00.000Z')
    world.refused(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-late', ranking: [people.member] },
      'monthly',
      'conflict',
    )
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
  })

  it('stores 48 hours after the day ends for a day finished on time', () => {
    const world = voted()
    expect(heldPoll(world.db, 'poll-z')?.closesAt).toBe(deadline)
  })
})

describe('who may start a Player from whose (Person and Player, decision 6)', () => {
  const other = ids.otherGroup
  /** The member, an organizer of the other group, made an organizer here too: someone who runs both. */
  function bothRun(): Harness {
    const world = harness({ subjects: true, shared: true })
    world.ok('updatePlayer', { playerId: people.member, role: 'admin' }, 'admin')
    return world
  }

  async function ask(world: Harness, as: Person, groupId: string, text: string) {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    const input = { groupId, text }
    const answer = await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      'startFromCandidates',
      input,
      null,
      now,
    )
    /* By subject, as the API answers it, is what the whole store answers. */
    expect({ status: answer.status, body: answer.body }, as).toEqual(
      world.query('startFromCandidates', input, as),
    )
    return answer
  }

  function found(answer: TaggedQueryResponse): [string, string][] {
    const body: unknown = answer.body
    if (typeof body !== 'object' || body === null || !('result' in body)) return []
    const result: unknown = body.result
    if (typeof result !== 'object' || result === null || !('players' in result)) return []
    return (result.players as { playerId: string; groupId: string }[]).map((row) => [
      row.playerId,
      row.groupId,
    ])
  }

  it("lists the Players of the asker's other groups they organize, never this group's own", async () => {
    const world = bothRun()
    /* Quinta's organizer, who also runs Domingo, finds Domingo's Iara. */
    expect(found(await ask(world, 'member', ids.group, 'iara'))).toEqual([
      [people.otherAdmin, other],
    ])
    /* "Bruno" is two Players: only Domingo's is offered to Quinta, and only Quinta's to Domingo. */
    const bruno = found(await ask(world, 'member', ids.group, 'bruno'))
    expect(bruno.every(([, group]) => group === other)).toBe(true)
    expect(bruno.length).toBe(1)
    expect(found(await ask(world, 'member', other, 'edu'))).toEqual([[people.dropIn, ids.group]])
  })

  it('offers nothing of a group the asker only plays in', async () => {
    const world = harness({ subjects: true, shared: true })
    /* An organizer of Domingo who is a member of Quinta: Quinta's Players are not theirs to copy. */
    expect(found(await ask(world, 'member', other, 'edu'))).toEqual([])
    /* Quinta's organizer, in no other group, has no one to start from. */
    expect(found(await ask(world, 'admin', ids.group, 'iara'))).toEqual([])
  })

  it('is refused to whoever does not organize the group the Player joins', async () => {
    const world = bothRun()
    for (const as of ['dropIn', 'guest'] as const) {
      expect((await ask(world, as, ids.group, 'iara')).body).toMatchObject({
        error: { code: 'forbidden' },
      })
    }
    expect((await ask(world, 'outsider', ids.group, 'iara')).body).toMatchObject({
      error: { code: 'notFound' },
    })
  })
})

describe('who is free to play', () => {
  type FreeAnswer = {
    posts: { post: { playerId: string }; player: Record<string, unknown> }[]
    total: number
    nextCursor: string | null
  }

  function freeOf(world: Harness, as: Person, input: object = {}): FreeAnswer {
    const answer = world.query('freePlayers', input, as)
    if (answer.status !== 200 || !('result' in answer.body)) {
      throw new Error(`freePlayers as ${as}: ${String(answer.status)}`)
    }
    return answer.body.result as FreeAnswer
  }

  function post(id: string, role = 'either') {
    return { availabilityId: id, role, weekdays: [2, 4], periods: ['evening'], area: 'Centro' }
  }

  /** Free now: a member (who runs the other group's calls), then the outsider; a lapsed and a withdrawn post too. */
  function world() {
    const world = harness({ subjects: true, shared: true })
    world.at('2026-11-20T12:00:00.000Z')
    world.ok('postAvailability', post('post-hired'), 'hired')
    world.at(start)
    world.ok('postAvailability', post('post-guest'), 'guest')
    world.ok('withdrawAvailability', { availabilityId: 'post-guest' }, 'guest')
    world.ok('postAvailability', post('post-outsider', 'goalkeeper'), 'outsider')
    world.at('2026-12-10T23:31:00.000Z')
    world.ok('postAvailability', post('post-member'), 'member')
    return world
  }

  /* A minor is left out by `isMinorOn`, which answers no one while the age rule is off (fixture). */
  it('lists the open posts to whoever runs calls, never their own, a lapsed or a withdrawn one', () => {
    const free = world()
    for (const as of ['admin', 'otherAdmin'] as const) {
      expect(
        freeOf(free, as).posts.map((row) => row.post.playerId),
        as,
      ).toEqual([people.member, people.outsider])
    }
    /* A post of the asker's own is theirs in `me`, not someone to invite. */
    expect(freeOf(free, 'member').posts.map((row) => row.post.playerId)).toEqual([people.outsider])
  })

  it('gives anyone who runs no calls an empty page', () => {
    const free = world()
    for (const as of ['monthly', 'guest', 'outsider', 'teen'] as const) {
      expect(freeOf(free, as), as).toEqual({ posts: [], total: 0, nextCursor: null })
    }
  })

  it('names each player by what recognises them, never a contact or a birth date', () => {
    const [first] = freeOf(world(), 'admin').posts
    expect(Object.keys(first?.player ?? {}).sort()).toEqual(['firstName', 'playerId'])
  })

  it('pages newest first, answers by id alone, and refuses a cursor it did not give', () => {
    const free = world()
    const one = freeOf(free, 'admin', { limit: 1 })
    expect(one.posts.map((row) => row.post.playerId)).toEqual([people.member])
    expect(one.nextCursor).not.toBeNull()
    const two = freeOf(free, 'admin', { limit: 1, cursor: one.nextCursor })
    /* The count is the whole list's on every page, never the page's. */
    expect(one.total).toBe(2)
    expect(two).toMatchObject({ nextCursor: null, total: 2 })
    expect(two.posts.map((row) => row.post.playerId)).toEqual([people.outsider])
    expect(
      freeOf(free, 'admin', { playerIds: [people.outsider, people.guest] }).posts.map(
        (row) => row.post.playerId,
      ),
    ).toEqual([people.outsider])
    expect(free.query('freePlayers', { cursor: 'nope' }, 'admin').body).toMatchObject({
      error: { code: 'invalid' },
    })
  })

  it('lists a post of someone with a Person and no Player, as every sign-up from P3b is', () => {
    const free = world()
    /* The outsider has an account and no group (`seedPeople`): a Person, no Player anywhere. */
    expect(free.db.get('players', people.outsider)).toBeUndefined()
    const [row] = freeOf(free, 'admin', { playerIds: [people.outsider] }).posts
    expect(row?.player).toEqual({ playerId: people.outsider, firstName: 'Hugo' })
  })

  it('leaves out a member whose Player there has another id than the Person the post names', () => {
    const free = world()
    /* In Domingo the member is a Player derived from his Person's id; his post names the Person. */
    const there = `${people.member}~${ids.otherGroup}`
    expect(free.db.get('players', there)?.personId).toBe(people.member)
    const hiring = freeOf(free, 'otherAdmin', { outside: ids.otherGroup })
    expect(hiring.posts.map((row) => row.post.playerId)).toEqual([people.outsider])
  })

  it("narrows to a role and leaves a group's own players out for whoever runs its calls", () => {
    const free = world()
    function who(answer: FreeAnswer) {
      return answer.posts.map((row) => row.post.playerId)
    }
    /* Free for either fits both roles. */
    expect(who(freeOf(free, 'admin', { role: 'goalkeeper' }))).toEqual([
      people.member,
      people.outsider,
    ])
    expect(freeOf(free, 'admin', { role: 'outfield' })).toMatchObject({ total: 1 })
    expect(who(freeOf(free, 'admin', { role: 'outfield' }))).toEqual([people.member])
    const hiring = freeOf(free, 'admin', { role: 'goalkeeper', outside: ids.group })
    expect(who(hiring)).toEqual([people.outsider])
    expect(hiring.total).toBe(1)
    /* Who is in a group is not told to whoever runs another group's calls. */
    expect(free.query('freePlayers', { outside: ids.group }, 'otherAdmin').body).toMatchObject({
      error: { code: 'forbidden' },
    })
  })
})

describe("a person's coming championship games by subject", () => {
  async function coming(
    world: Harness,
    as: Person,
    held: string | null = null,
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      'comingGames',
      {},
      held,
      now,
    )
  }

  function gamesOf(answer: TaggedQueryResponse) {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return queries.comingGames.output.parse(answer.body.result).games
  }

  /** A knockout of four in `ids.group`, nobody on a team yet. */
  function cup(): Harness {
    const world = harness({ subjects: true, shared: true })
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-k',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((key) => ({ teamId: `cup-k-${key}`, name: key })),
      },
      'admin',
    )
    /* The first round on the calendar, a day apart; later rounds wait for their teams. */
    const games = world.db
      .rows('matches')
      .filter((row) => row.context.kind === 'competition' && row.context.competitionId === 'cup-k')
      .map((match) => ({ match, plan: planOf(match) }))
      .filter(({ plan }) => plan.round === 1)
      .sort((a, b) => a.match.id.localeCompare(b.match.id))
    world.ok(
      'planMatches',
      {
        competitionId: 'cup-k',
        changes: games.map(({ match, plan }, at) => ({
          matchId: match.id,
          before: plan,
          after: { ...plan, scheduledAt: `2026-06-0${String(at + 1)}T20:00:00.000Z` },
        })),
      },
      'admin',
    )
    return world
  }

  /** The cup's games with a time, earliest first. */
  function dated(world: Harness) {
    return world.db
      .rows('matches')
      .filter(
        (row) =>
          row.context.kind === 'competition' &&
          row.context.competitionId === 'cup-k' &&
          row.scheduledAt !== undefined,
      )
      .sort(
        (a, b) =>
          (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '') || a.id.localeCompare(b.id),
      )
  }

  /** Puts each person on the bench of a team. */
  function onTeams(world: Harness, sides: ReadonlyMap<string, string>) {
    const competition = world.db.get('competitions', 'cup-k')
    if (competition === undefined) throw new Error('No cup')
    world.ok(
      'changeCompetitionTeams',
      {
        competitionId: 'cup-k',
        changes: competition.teams.flatMap((team) => {
          const playerId = sides.get(team.id)
          return playerId === undefined
            ? []
            : [
                {
                  teamId: team.id,
                  before: team,
                  after: { ...team, lineup: { ...team.lineup, bench: [playerId] } },
                },
              ]
        }),
      },
      'admin',
    )
  }

  /** The member on the home side of the first dated game, the monthly payer on its away side. */
  function sided(): { world: Harness; home: string; away: string } {
    const world = cup()
    const [first] = dated(world)
    if (first === undefined) throw new Error('No game was dated')
    onTeams(
      world,
      new Map([
        [first.homeTeamId, people.member],
        [first.awayTeamId, people.monthly],
      ]),
    )
    return { world, home: first.homeTeamId, away: first.awayTeamId }
  }

  it('answers from its subjects as the whole store does, to every reader', async () => {
    const { world } = sided()
    for (const as of [
      'admin',
      'member',
      'monthly',
      'dropIn',
      'guest',
      'outsider',
      'otherAdmin',
    ] as const) {
      const answer = await coming(world, as)
      const fromStore = world.query('comingGames', {}, as)
      expect({ status: answer.status, body: answer.body }, as).toEqual(fromStore)
    }
  })

  it("serves only the games of the asker's own team", async () => {
    const { world, home, away } = sided()
    const member = gamesOf(await coming(world, 'member'))
    expect(member.length).toBeGreaterThan(0)
    expect(member.every((game) => game.homeTeamId === home || game.awayTeamId === home)).toBe(true)
    const monthly = gamesOf(await coming(world, 'monthly'))
    expect(monthly.every((game) => game.homeTeamId === away || game.awayTeamId === away)).toBe(true)
    /* On no team: nothing, though they see the whole schedule elsewhere. */
    expect(gamesOf(await coming(world, 'admin'))).toEqual([])
    expect(gamesOf(await coming(world, 'otherAdmin'))).toEqual([])
  })

  it('serves nothing of a group left, and does not refuse', async () => {
    const { world } = sided()
    const membershipId = world.player('member')?.membershipId
    if (membershipId === undefined) throw new Error('The member has no membership')
    world.ok('removeMember', { membershipId }, 'admin')
    const left = await coming(world, 'member')
    expect(left.status).toBe(200)
    expect(gamesOf(left)).toEqual([])
  })

  it("stays put on a day's taps, and moves when a game is moved or a team changes", async () => {
    const { world } = sided()
    const held = tagOf(await coming(world, 'member'))
    world.ok(
      'answerSession',
      { attendanceId: 'a-ahead-k', sessionId: ids.ahead, playerId: people.member, answer: 'in' },
      'member',
    )
    expect((await coming(world, 'member', held)).status).toBe(304)
    const [first] = dated(world)
    if (first === undefined) throw new Error('No game was dated')
    const plan = planOf(first)
    world.ok(
      'planMatches',
      {
        competitionId: 'cup-k',
        changes: [
          {
            matchId: first.id,
            before: plan,
            after: { ...plan, scheduledAt: '2026-06-09T20:00:00.000Z' },
          },
        ],
      },
      'admin',
    )
    const moved = await coming(world, 'member', held)
    expect(moved.status).toBe(200)
    expect(gamesOf(moved).find((game) => game.matchId === first.id)?.scheduledAt).toBe(
      '2026-06-09T20:00:00.000Z',
    )
    /* The admin joins a team: their games appear. */
    const before = tagOf(await coming(world, 'admin'))
    const third = world.db
      .get('competitions', 'cup-k')
      ?.teams.find((team) => team.id !== first.homeTeamId && team.id !== first.awayTeamId)
    if (third === undefined) throw new Error('No third team')
    onTeams(world, new Map([[third.id, people.admin]]))
    const joined = await coming(world, 'admin', before)
    expect(joined.status).toBe(200)
    expect(gamesOf(joined).length).toBeGreaterThan(0)
  })

  function tagOf(answer: TaggedQueryResponse): string {
    if (answer.etag === undefined) throw new Error(`untagged: ${String(answer.status)}`)
    return answer.etag
  }
})

describe("a hired reader's own groups and the group they were hired by (C27.10)", () => {
  async function ask(
    world: Harness,
    as: Person,
    name: 'myGroups' | 'startFromCandidates' | 'groupForm' | 'groupBonds',
    input: object,
  ): Promise<TaggedQueryResponse> {
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    const now = world.now()
    /* No whole store: the slice the API reads, which is where a group that will not open is felt. */
    return await answerQueryBySubject(
      mockSubjectSource(world.db, log),
      mockSubjectReader(world.db, people[as], Instant.parse(now.toISOString())),
      name,
      input,
      null,
      now,
    )
  }

  function groupsOf(answer: TaggedQueryResponse): string[] {
    if (answer.status !== 200 || !('result' in answer.body)) throw new Error(String(answer.status))
    return queries.myGroups.output.parse(answer.body.result).groups.map((row) => row.groupId)
  }

  /** Domingo's organizer, hired from outside for a day of Quinta: a visitor Player there now. */
  function hired(): Harness {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'openCall',
      {
        kind: 'session',
        callId: 'call-c27',
        groupId: ids.group,
        sessionId: ids.ahead,
        role: 'outfield',
        spots: 1,
        policy: { kind: 'open' },
      },
      'admin',
    )
    world.ok('applyToCall', { callId: 'call-c27' }, 'otherAdmin')
    world.ok(
      'decideApplication',
      {
        callId: 'call-c27',
        playerId: people.otherAdmin,
        decision: 'accepted',
        attendanceId: 'a-c27',
        membershipId: 'm-c27',
        teamId: 't-c27',
      },
      'admin',
    )
    return world
  }

  it('keeps every group of theirs for someone hired by another, and leaves the hiring group out', async () => {
    const world = hired()
    const answer = await ask(world, 'otherAdmin', 'myGroups', {})
    expect(answer.status).toBe(200)
    expect(groupsOf(answer)).toEqual([ids.otherGroup])
    expect(answer.etag).toBeDefined()
    /* Starting a Player in Domingo from their other groups: Quinta, where they only visit, is no roster of theirs. */
    const candidates = await ask(world, 'otherAdmin', 'startFromCandidates', {
      groupId: ids.otherGroup,
      text: 'Ada',
    })
    expect(candidates.status).toBe(200)
    expect(candidates.body).toEqual({ result: { players: [] } })
  })

  it('keeps the rest for someone who left one group', async () => {
    const world = harness({ subjects: true, shared: true })
    const membershipId = world.player('member')?.membershipId
    if (membershipId === undefined) throw new Error('The member has no membership')
    world.ok('removeMember', { membershipId }, 'admin')
    expect(groupsOf(await ask(world, 'member', 'myGroups', {}))).toEqual([ids.otherGroup])
  })

  it("still refuses the hired reader the group's form and bonds, which are its members'", async () => {
    const world = hired()
    for (const name of ['groupForm', 'groupBonds'] as const) {
      expect((await ask(world, 'otherAdmin', name, { groupId: ids.group })).status, name).toBe(404)
      expect((await ask(world, 'member', name, { groupId: ids.group })).status, name).toBe(200)
    }
  })
})

/**
 * The voices a stored ranked vote is counted with now (decision 68): its own
 * once closed, its group's organizers while open.
 */
function voicesNowOf(world: Harness, stored: Row<'polls'>): Voices {
  if (stored.kind !== 'bestPlayer') return 'two'
  if (stored.status === 'closed') return stored.voices ?? 'two'
  return voicesOfGroupAt(
    world.db,
    world.db.get('sessions', stored.sessionId)?.groupId,
    Instant.parse(world.now().toISOString()),
  )
}

describe('polls by subject (C27.9)', () => {
  /** Of a poll row as sent: the voters it names. */
  function votersOf(row: unknown): string[] {
    const poll = Poll.parse(row)
    return poll.kind === 'bestGoal'
      ? (poll.votes ?? []).map((vote) => vote.voterId)
      : (poll.ballots ?? []).map((ballot) => ballot.voterId)
  }

  /** A poll row as sent: the reader's own vote at most, and the count of the stored row, all of it. */
  function expectSent(world: Harness, as: Person, rows: readonly unknown[] | undefined): number {
    for (const row of rows ?? []) {
      const sent = Poll.parse(row)
      const stored = heldPoll(world.db, sent.id)
      if (stored === undefined) throw new Error(`no poll ${sent.id}`)
      const selves = new Set<string>(
        as === 'outsider' ? [people.outsider, visitorOf] : [people[as]],
      )
      expect(
        votersOf(sent).every((voter) => selves.has(voter)),
        `${sent.id} to ${as}`,
      ).toBe(true)
      const voices = voicesNowOf(world, stored)
      expect(sent, `${sent.id} to ${as}`).toEqual(pollAsRead(selves, stored, voices))
      if (stored.kind === 'bestGoal' && sent.kind === 'bestGoal') {
        expect(sent.result?.tally, sent.id).toEqual(tallyVotes(stored.votes ?? []))
      }
      if (stored.kind === 'bestPlayer' && sent.kind === 'bestPlayer') {
        expect(sent.result?.shown, sent.id).toEqual(bestShown(stored.ballots ?? [], voices))
      }
    }
    return rows?.length ?? 0
  }

  const readers = ['admin', 'member', 'monthly', 'guest', 'outsider'] as const
  /** The hired player's Player in the group, which his votes name. */
  const visitorOf = 'p-outsider-visit'

  it("sends every reader their own vote and the server's count, never who voted for whom, on every path", async () => {
    const world = harness({ subjects: true, shared: true })
    playing(world, { role: 'outfield' })
    /* Three votes on the open best goal: a member's (the fixture's), an organizer's, the hired player's. */
    world.ok('castVote', { pollId: 'poll-live', choiceId: people.member }, 'admin')
    /* As a hire writes it (`admitPlayer`): his visitor Player in the group, linked to his Person, votes. */
    world.db.put(
      'players',
      Player.parse({
        id: 'p-outsider-visit',
        firstName: 'Hugo',
        ageBand: 'adult',
        groupId: ids.group,
        personId: people.outsider,
        linkedAt: '2026-12-09T12:30:00.000Z',
        standing: { kind: 'visitor' },
      }),
    )
    world.ok('castVote', { pollId: 'poll-live', choiceId: people.admin }, 'outsider')
    const stored = heldPoll(world.db, 'poll-live')
    expect(stored?.kind === 'bestGoal' ? (stored.votes ?? []).length : 0).toBe(3)

    /* The hired player is sent his own vote back: his visitor Player is one of his selves. */
    const his = (await whole(world, 'outsider', day)).rows.polls ?? []
    expect(votersOf(his[0])).toEqual([visitorOf])
    /* Whole, while open: everyone who may read the day, the hired player too. */
    const before = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of readers) {
      const opened = await whole(world, as, day)
      before.set(as, opened)
      expect(expectSent(world, as, opened.rows.polls), as).toBe(1)
    }

    /* The day finishes; two ranked ballots, then the organizer closes the vote. */
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-best', courtEntryId: 'court-best' },
      'admin',
    )
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-best', ranking: [people.monthly] },
      'admin',
    )
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-best', ranking: [people.monthly, people.hired] },
      'member',
    )

    /* A command's rows: the member changes his vote; what comes back is his own and the count. */
    const answered = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'castVote',
            commandId: 'c-vote',
            input: { pollId: 'poll-live', choiceId: people.outsider },
          },
        ],
      },
      people.member,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [outcome] = answered.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
    const wrote = outcome.wrote.find((entry) => entry.subject === day)
    expect(expectSent(world, 'member', wrote?.changed.polls)).toBe(1)

    const closed = await world.backend.executeBatch(
      { commands: [{ name: 'closePoll', commandId: 'c-close', input: { pollId: 'poll-best' } }] },
      people.admin,
    )
    if (closed.status !== 200) throw new Error(JSON.stringify(closed.body))
    const [shut] = closed.body.outcomes
    if (shut?.outcome !== 'applied') throw new Error(JSON.stringify(shut))
    expect(
      expectSent(world, 'admin', shut.wrote.find((entry) => entry.subject === day)?.changed.polls),
    ).toBe(1)
    expect(heldPoll(world.db, 'poll-best')?.status).toBe('closed')

    for (const as of readers) {
      /* "Since" what each device held: the polls that moved, cut alike. */
      const held = before.get(as)
      if (held === undefined) throw new Error(as)
      const [since] = (
        await read(world, as, [{ key: day, since: held.version, access: held.access }])
      ).subjects
      if (since?.kind !== 'since') throw new Error(`${as}: ${String(since?.kind)}`)
      expect(expectSent(world, as, since.changed.polls), as).toBe(2)
      /* Whole again, one open and one closed. */
      expect(expectSent(world, as, (await whole(world, as, day)).rows.polls), as).toBe(2)
    }
    /* The history's answers count the closed vote and name no voter: no row of a poll travels there. */
    const log = world.subjectLog
    if (log === undefined) throw new Error('This world keeps no subjects')
    for (const as of ['admin', 'member', 'monthly', 'guest'] as const) {
      expect((await whole(world, as, history)).rows.polls, as).toBeUndefined()
      for (const [name, input] of [
        ['groupFacts', { groupId: ids.group, limit: 10 }],
        ['groupForm', { groupId: ids.group }],
        ['career', {}],
      ] as const) {
        const answer = await answerQueryBySubject(
          mockSubjectSource(world.db, log),
          mockSubjectReader(world.db, people[as], Instant.parse(world.now().toISOString())),
          name,
          input,
          null,
          world.now(),
        )
        expect(answer.status, `${name} to ${as}`).toBe(200)
        expect(JSON.stringify(answer), `${name} to ${as}`).not.toContain('voterId')
      }
    }
  })

  it("sends a championship's award vote cut alike: the reader's own ballot and everyone's ranking", async () => {
    const world = harness({ subjects: true, shared: true })
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-award',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-06-01T09:00',
        endsAt: '2026-06-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({ teamId: `award-${letter}`, name: letter })),
      },
      'admin',
    )
    const at = '2026-07-01T12:00:00.000Z'
    const stored = {
      id: 'poll-award',
      competitionId: CompetitionId.parse('cup-award'),
      award: 'bestPlayer' as const,
      ballots: [
        { voterId: people.admin, voice: 'organizer' as const, ranking: [people.member], at },
        { voterId: people.member, voice: 'player' as const, ranking: [people.monthly], at },
        { voterId: people.monthly, voice: 'player' as const, ranking: [people.member], at },
      ],
    }
    world.db.put('competitionPolls', stored as unknown as Row<'competitionPolls'>)
    const row = world.db.get('competitionPolls', 'poll-award')
    if (row === undefined) throw new Error('no award poll')
    for (const as of ['admin', 'member', 'guest'] as const) {
      const sent = (await whole(world, as, 'cup:cup-award')).rows.competitionPolls ?? []
      /* The group keeps no log of organizers in this world: two voices, as before decision 68. */
      expect(sent, as).toEqual([competitionPollAsRead(new Set([people[as]]), row, 'two')])
      const [poll] = sent as Row<'competitionPolls'>[]
      expect(
        (poll?.ballots ?? []).every((ballot) => ballot.voterId === people[as]),
        as,
      ).toBe(true)
      /* One organizer ranked: the order alone (C27.21, decision 60). */
      expect(poll?.result?.shown, as).toEqual(bestShown(row.ballots ?? [], 'two'))
      expect(poll?.result?.shown.detail, as).toBe('order')
    }
  })
})

describe('a ranked poll never shows a single ballot, by subject (C27.21, decision 60)', () => {
  /** What a result sends besides who is where: any of these lets a ballot be worked back. */
  const detail = /"(score|firsts|parts|weight|ballots)"/

  /**
   * The day's ranked vote as sent to `as`: their own ballot at most, what the
   * rule shows of every ballot, and for an older tab nothing but the order.
   */
  function shownTo(world: Harness, as: Person, rows: readonly unknown[] | undefined) {
    const sent = (rows ?? []).map((row) => Poll.parse(row)).find((row) => row.id === 'poll-one')
    const stored = heldPoll(world.db, 'poll-one')
    if (sent?.kind !== 'bestPlayer' || stored?.kind !== 'bestPlayer') {
      throw new Error(`no ranked vote to ${as}`)
    }
    const voices = voicesNowOf(world, stored)
    expect(sent, as).toEqual(pollAsRead(new Set([people[as]]), stored, voices))
    expect(
      (sent.ballots ?? []).every((ballot) => ballot.voterId === people[as]),
      as,
    ).toBe(true)
    const shown = sent.result?.shown
    if (shown === undefined) throw new Error(`no result to ${as}`)
    expect(shown, as).toEqual(bestShown(stored.ballots ?? [], voices))
    if (shown.detail === 'order') {
      expect(JSON.stringify(shown), as).not.toMatch(detail)
      expect(
        sent.result?.best?.standings.every((row) => row.score === 0 && row.firsts === 0),
        as,
      ).toBe(true)
      expect(sent.result?.best?.parts.organizer.ballots, as).toBe(0)
      expect(sent.result?.best?.parts.player.ballots, as).toBe(0)
    } else expect(sent.result?.best, as).toEqual(bestOf(stored.ballots ?? []))
    return shown
  }

  it("sends nobody Ada's ballot, on any path, while she is the one organizer who ranked", async () => {
    const world = harness({ subjects: true, shared: true })
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-one', courtEntryId: 'court-one' },
      'admin',
    )
    /* Ada is the only organizer; she puts Bruno fifth. Two players rank. */
    const adas = [people.monthly, people.hired, people.dropIn, people.guest, people.member]
    world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-one', ranking: adas }, 'admin')
    for (const [as, ranking] of [
      ['member', [people.monthly, people.hired]],
      ['hired', [people.member, people.monthly]],
    ] as const) {
      world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-one', ranking }, as)
    }

    const readers = ['admin', 'member', 'monthly', 'guest'] as const
    const before = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of readers) {
      const opened = await whole(world, as, day)
      before.set(as, opened)
      const shown = shownTo(world, as, opened.rows.polls)
      expect(shown.detail, as).toBe('order')
      /* No "Organizadores: Bruno 5o": the older tab's organizers' part is empty too. */
      const sent = (opened.rows.polls ?? []).map((row) => Poll.parse(row))
      for (const poll of sent) {
        if (poll.kind === 'bestPlayer')
          expect(poll.result?.best?.parts.organizer.standings).toEqual([])
      }
    }

    /* A command's rows: a third player ranks; what comes back is the order. */
    const answered = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'submitBallot',
            commandId: 'c-rank',
            input: { sessionId: ids.live, pollId: 'poll-one', ranking: [people.member] },
          },
        ],
      },
      people.dropIn,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [outcome] = answered.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
    const wrote = outcome.wrote.find((entry) => entry.subject === day)
    expect(shownTo(world, 'dropIn', wrote?.changed.polls).detail).toBe('order')

    /* Caio becomes an organizer and ranks: two in each voice, and everything shows. */
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    world.ok(
      'submitBallot',
      { sessionId: ids.live, pollId: 'poll-one', ranking: [people.member, people.hired] },
      'monthly',
    )
    const stored = heldPoll(world.db, 'poll-one')
    expect(
      stored?.kind === 'bestPlayer' ? (stored.ballots ?? []).map((ballot) => ballot.voice) : [],
    ).toEqual(['organizer', 'player', 'player', 'player', 'organizer'])
    const held = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of ['admin', 'member', 'guest'] as const) {
      const from = before.get(as)
      if (from === undefined) throw new Error(as)
      const [since] = (
        await read(world, as, [{ key: day, since: from.version, access: from.access }])
      ).subjects
      if (since?.kind !== 'since') throw new Error(`${as}: ${String(since?.kind)}`)
      expect(shownTo(world, as, since.changed.polls).detail, as).toBe('full')
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls).detail, as).toBe('full')
      held.set(as, await whole(world, as, day))
    }

    /* Caio takes his ballot back: Ada is alone again, and the detail goes with it. */
    world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-one', ranking: [] }, 'monthly')
    for (const as of ['admin', 'member', 'guest'] as const) {
      const from = held.get(as)
      if (from === undefined) throw new Error(as)
      const [since] = (
        await read(world, as, [{ key: day, since: from.version, access: from.access }])
      ).subjects
      if (since?.kind !== 'since') throw new Error(`${as}: ${String(since?.kind)}`)
      expect(shownTo(world, as, since.changed.polls).detail, as).toBe('order')
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls).detail, as).toBe('order')
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls).detail, as).toBe('order')
    }
  })
})

describe('a group of fewer than two organizers has one voice, by command and subject (C27.24, decision 68)', () => {
  const finished = '2026-12-10T22:00:00.000Z'
  /** The release that starts every group's log of organizers (its upgrade). */
  const released = Instant.parse('2026-12-01T00:00:00.000Z')
  /** What only two voices send: any of these would draw "Organizadores" or "Democracia". */
  const parts = /"(parts|weight|voice)"/
  const readers = ['admin', 'member', 'monthly', 'guest'] as const

  /** Tonight finished in a group whose log the upgrade started: Ada organizes it alone. */
  function aloneTonight(open: Partial<OpenAreas> = {}) {
    const world = harness({ subjects: true, shared: true, open })
    world.at(finished)
    startOrganizerLogs(world.db, () => released)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-v', courtEntryId: 'court-v' },
      'admin',
    )
    return world
  }

  function rank(world: Harness, as: Person, ranking: string[]) {
    world.ok('submitBallot', { sessionId: ids.live, pollId: 'poll-v', ranking }, as)
  }

  /** The day's ranked vote as sent to `as`: the reader's own ballot at most, and one count for all. */
  function shownTo(world: Harness, as: Person, rows: readonly unknown[] | undefined) {
    const sent = (rows ?? []).map((row) => Poll.parse(row)).find((row) => row.id === 'poll-v')
    const stored = heldPoll(world.db, 'poll-v')
    if (sent?.kind !== 'bestPlayer' || stored?.kind !== 'bestPlayer') {
      throw new Error(`no ranked vote to ${as}`)
    }
    expect(sent, as).toEqual(pollAsRead(new Set([people[as]]), stored, voicesNowOf(world, stored)))
    expect(
      (sent.ballots ?? []).every((ballot) => ballot.voterId === people[as]),
      as,
    ).toBe(true)
    const shown = sent.result?.shown
    if (shown === undefined) throw new Error(`no result to ${as}`)
    return shown
  }

  function logOf(world: Harness): number[] {
    return (world.db.get('groups', ids.group)?.organizers ?? []).map((line) => line.count)
  }

  it("counts Ada's ranking as any player's, with scores from three rankings, on every path", async () => {
    const world = aloneTonight()
    expect(logOf(world)).toEqual([1])
    rank(world, 'admin', [people.monthly, people.member])
    /* Two rankings: each voter could work the other's out, so still the order alone. */
    rank(world, 'hired', [people.member])
    const held = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of readers) {
      const opened = await whole(world, as, day)
      held.set(as, opened)
      /* Fewer than three rankings: the order, said as one voice's. */
      const shown = shownTo(world, as, opened.rows.polls)
      expect(shown, as).toEqual({
        detail: 'order',
        voices: 'one',
        standings: [
          { playerId: people.member, place: 1 },
          { playerId: people.monthly, place: 2 },
        ],
      })
    }

    /* A third player ranks: three rankings in all, the scores show, and no part does. */
    const answered = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'submitBallot',
            commandId: 'c-one-voice',
            input: { sessionId: ids.live, pollId: 'poll-v', ranking: [people.member] },
          },
        ],
      },
      people.dropIn,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [outcome] = answered.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
    const wrote = shownTo(
      world,
      'dropIn',
      outcome.wrote.find((entry) => entry.subject === day)?.changed.polls,
    )
    if (wrote.detail !== 'single') throw new Error(wrote.detail)
    expect(wrote.ballots).toBe(3)
    expect(JSON.stringify(wrote)).not.toMatch(parts)
    /* Equal weight: Bruno's 4 + 5 + 5 beat Caio's 5, though the organizer put Caio first. */
    expect(wrote.standings.map((row) => row.playerId)).toEqual([people.member, people.monthly])
    for (const as of readers) {
      const from = held.get(as)
      if (from === undefined) throw new Error(as)
      const [since] = (
        await read(world, as, [{ key: day, since: from.version, access: from.access }])
      ).subjects
      if (since?.kind !== 'since') throw new Error(`${as}: ${String(since?.kind)}`)
      expect(shownTo(world, as, since.changed.polls), as).toEqual(wrote)
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls), as).toEqual(wrote)
    }
    /* Her ballot is still stamped an organizer's: one voice is how it is counted, not who she is. */
    const stored = heldPoll(world.db, 'poll-v')
    expect(
      stored?.kind === 'bestPlayer' ? (stored.ballots ?? []).map((ballot) => ballot.voice) : [],
    ).toEqual(['organizer', 'player', 'player'])
    /* An older tab (f849ab12) draws it as a vote nobody organizes: all of it in the players' part. */
    const sent = (await whole(world, 'member', day)).rows.polls?.map((row) => Poll.parse(row))
    const best = sent?.find((row) => row.id === 'poll-v')
    if (best?.kind !== 'bestPlayer') throw new Error('no ranked vote')
    expect(best.result?.best?.parts.organizer.ballots).toBe(0)
    expect(best.result?.best?.parts.player.ballots).toBe(3)
    expect(best.result?.best?.standings).toEqual(wrote.standings)
  })

  it('takes a second organizer to the open vote, fixes the voices at its close, and a later loss changes nothing', async () => {
    const world = aloneTonight()
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    const before = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of readers) before.set(as, await whole(world, as, day))

    /* Caio becomes an organizer: two voices from now on, and the open vote counts so. */
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    expect(logOf(world)).toEqual([1, 2])
    for (const as of readers) {
      const from = before.get(as)
      if (from === undefined) throw new Error(as)
      /* No ballot moved, but how it counts did: each device reads the day whole. */
      const [again] = (
        await read(world, as, [{ key: day, since: from.version, access: from.access }])
      ).subjects
      if (again?.kind !== 'whole') throw new Error(`${as}: ${String(again?.kind)}`)
      expect(shownTo(world, as, again.rows.polls), as).toMatchObject({
        detail: 'order',
        voices: 'two',
      })
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls).detail, as).toBe('order')
    }

    /* Closed with two organizers: so it is counted from then on. */
    world.ok('closePoll', { pollId: 'poll-v' }, 'admin')
    const closed = heldPoll(world.db, 'poll-v')
    expect(closed?.kind === 'bestPlayer' ? closed.voices : undefined).toBe('two')
    const crowned = closed === undefined ? null : pollWinner(closed)

    /* Caio steps down: the group is back to one voice, the closed vote is not. */
    world.ok('updatePlayer', { playerId: people.monthly, role: 'member' }, 'admin')
    expect(logOf(world)).toEqual([1, 2, 1])
    for (const as of readers) {
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls), as).toMatchObject({
        detail: 'order',
        voices: 'two',
      })
    }
    const after = heldPoll(world.db, 'poll-v')
    expect(after === undefined ? null : pollWinner(after)).toBe(crowned)
  })

  it('counts a vote closed by its deadline with the organizers at the deadline, whenever the close is written', () => {
    const world = aloneTonight()
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    /* Past the deadline (48 hours after tonight), with nobody's request having closed it yet. */
    world.at('2026-12-13T10:00:00.000Z')
    const at = Instant.parse(world.now().toISOString())
    const scope = { groups: new Set<string>([ids.group]) }
    /* What the API's scoped close reads closes it alike, the group's log included. */
    const read = closeReads(world.db, scope.groups)
    expect(read.groups.map((group) => group.id)).toEqual([ids.group])
    const part = rowsDb(
      [
        ...read.polls.map((row) => ({ resource: 'polls' as const, row })),
        ...read.sessions.map((row) => ({ resource: 'sessions' as const, row })),
        ...read.groups.map((row) => ({ resource: 'groups' as const, row })),
      ],
      [],
    )
    expect(duePollIds(part, at, scope)).toEqual(['poll-v'])
    /* The deadline and the log line in force then, from those rows alone. */
    const tonight = part.get('sessions', ids.live)
    const due = part.get('polls', 'poll-v')
    if (tonight === undefined || due === undefined) throw new Error('not read')
    expect(voicesOfGroupAt(part, ids.group, pollClosesAt(due, tonight))).toBe('one')
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    const stored = heldPoll(world.db, 'poll-v')
    expect(stored?.kind === 'bestPlayer' ? stored.voices : undefined).toBe('one')

    /* A second organizer named after the deadline, before the close was written, would count two. */
    const later = aloneTonight()
    rank(later, 'admin', [people.monthly, people.member])
    rank(later, 'hired', [people.member])
    later.at('2026-12-13T10:00:00.000Z')
    later.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    later.backend.closeDuePolls(people.member)
    const closed = heldPoll(later.db, 'poll-v')
    expect(closed?.status).toBe('closed')
    expect(closed?.kind === 'bestPlayer' ? closed.voices : undefined).toBe('one')
  })

  it('starts the log of a group at its creation, with its one organizer', () => {
    const world = harness({ subjects: true })
    world.at(finished)
    world.ok(
      'createGroup',
      {
        groupId: 'g-one-voice',
        membershipId: 'm-one-voice',
        name: 'Nova',
        dropInFee: 2000,
        monthlyFee: 8000,
        slots: [{ id: 'slot-one-voice', weekday: 4, startTime: '21:00', venueId: ids.venue }],
      },
      'outsider',
    )
    expect(world.db.get('groups', 'g-one-voice')?.organizers).toEqual([
      { at: Instant.parse(finished), count: 1 },
    ])
    /* A command that touches a Player of a group with no log yet starts none. */
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    expect(logOf(world)).toEqual([])
  })

  it('writes no log and no stamp while the build does not write row shape 14, and counts two voices', async () => {
    const world = harness({ subjects: true, shared: true, open: { voiceCount: false } })
    world.at(finished)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-v', courtEntryId: 'court-v' },
      'admin',
    )
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    world.ok('updatePlayer', { playerId: people.monthly, role: 'member' }, 'admin')
    world.ok('closePoll', { pollId: 'poll-v' }, 'admin')
    expect(world.db.get('groups', ids.group)?.organizers).toBeUndefined()
    const stored = heldPoll(world.db, 'poll-v')
    expect(stored === undefined ? false : 'voices' in stored).toBe(false)
    for (const as of readers) {
      expect(shownTo(world, as, (await whole(world, as, day)).rows.polls), as).toMatchObject({
        detail: 'order',
        voices: 'two',
      })
    }
  })

  it("counts a championship's award vote with its group's organizers, alike by subject and since", async () => {
    const world = aloneTonight()
    const fit = presetFor('knockout', 4, stageNames)
    if (!fit.fits) throw new Error('A knockout of four does not fit')
    world.ok(
      'createCompetition',
      {
        competitionId: 'cup-voice',
        name: 'Copa',
        format: 'society',
        groupId: ids.group,
        startsAt: '2026-12-20T09:00',
        endsAt: '2026-12-30T18:00',
        stages: fit.stages,
        teams: ['a', 'b', 'c', 'd'].map((letter) => ({ teamId: `voice-${letter}`, name: letter })),
      },
      'admin',
    )
    const at = finished
    world.db.put('competitionPolls', {
      id: 'poll-cup-voice',
      competitionId: CompetitionId.parse('cup-voice'),
      award: 'bestPlayer',
      ballots: [
        { voterId: people.admin, voice: 'organizer', ranking: [people.member], at },
        { voterId: people.member, voice: 'player', ranking: [people.monthly], at },
        { voterId: people.hired, voice: 'player', ranking: [people.member], at },
      ],
    } as unknown as Row<'competitionPolls'>)
    const key = 'cup:cup-voice'
    function cupShown(rows: readonly unknown[] | undefined) {
      const [poll] = (rows ?? []) as Row<'competitionPolls'>[]
      return poll?.result?.shown.detail
    }
    const held = new Map<Person, Awaited<ReturnType<typeof whole>>>()
    for (const as of readers) {
      const opened = await whole(world, as, key)
      held.set(as, opened)
      expect(cupShown(opened.rows.competitionPolls), as).toBe('single')
    }
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    for (const as of readers) {
      const from = held.get(as)
      if (from === undefined) throw new Error(as)
      const [again] = (await read(world, as, [{ key, since: from.version, access: from.access }]))
        .subjects
      if (again?.kind !== 'whole') throw new Error(`${as}: ${String(again?.kind)}`)
      expect(cupShown(again.rows.competitionPolls), as).toBe('order')
      expect(cupShown((await whole(world, as, key)).rows.competitionPolls), as).toBe('order')
    }
  })

  it('starts every log once, at the upgrade: a vote closing after counts by it, one whose deadline passed before keeps two (C27.25)', () => {
    /* The store as the release before left it: no log, no stamp. */
    const world = harness({ subjects: true, shared: true })
    world.at(finished)
    world.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-v', courtEntryId: 'court-v' },
      'admin',
    )
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    rank(world, 'dropIn', [people.member])
    world.ok('deleteGroup', { groupId: ids.otherGroup }, 'otherAdmin')
    expect(world.db.get('groups', ids.group)?.organizers).toBeUndefined()

    /* The upgrade, the day after tonight: every group, the deleted one too, from that moment. */
    const upgraded = Instant.parse('2026-12-11T12:00:00.000Z')
    expect(startOrganizerLogs(world.db, () => upgraded)).toBe(true)
    expect(world.db.get('groups', ids.group)?.organizers).toEqual([{ at: upgraded, count: 1 }])
    expect(world.db.get('groups', ids.otherGroup)?.organizers).toEqual([{ at: upgraded, count: 2 }])
    /* Run again, or after a cut: nothing more is written. */
    const once = world.snapshot()
    expect(startOrganizerLogs(world.db, () => Instant.parse('2026-12-11T13:00:00.000Z'))).toBe(
      false,
    )
    expect(world.snapshot()).toBe(once)
    /* Closing at its deadline, after the upgrade: one voice, the scores of three rankings. */
    world.at('2026-12-12T23:00:00.000Z')
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    const closed = heldPoll(world.db, 'poll-v')
    expect(closed?.kind === 'bestPlayer' ? closed.voices : undefined).toBe('one')

    /* Its deadline passed before the upgrade, its close written after: two voices, as it was counted. */
    const late = harness({ subjects: true, shared: true })
    late.at(finished)
    late.ok(
      'finishSession',
      { sessionId: ids.live, pollId: 'poll-v', courtEntryId: 'court-v' },
      'admin',
    )
    rank(late, 'admin', [people.monthly, people.member])
    rank(late, 'hired', [people.member])
    rank(late, 'dropIn', [people.member])
    startOrganizerLogs(late.db, () => Instant.parse('2026-12-13T12:00:00.000Z'))
    late.at('2026-12-13T13:00:00.000Z')
    expect(late.backend.closeDuePolls(people.member)).toBe(1)
    const kept = heldPoll(late.db, 'poll-v')
    expect(kept?.kind === 'bestPlayer' ? kept.voices : undefined).toBe('two')
  })

  it('counts an organizer who asked to be erased out while the request waits, and back if they cancel; a vote closed between keeps one voice (C27.25)', () => {
    const world = aloneTonight()
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    rank(world, 'dropIn', [people.member])
    world.ok('updatePlayer', { playerId: people.monthly, role: 'admin' }, 'admin')
    expect(logOf(world)).toEqual([1, 2])
    /* Caio asks to be erased: his Player is held, nobody organizes through it. */
    world.ok('requestErasure', { erasureId: 'erasure-voice', groupIds: [ids.group] }, 'monthly')
    expect(logOf(world)).toEqual([1, 2, 1])
    world.ok('closePoll', { pollId: 'poll-v' }, 'admin')
    const closed = heldPoll(world.db, 'poll-v')
    expect(closed?.kind === 'bestPlayer' ? closed.voices : undefined).toBe('one')
    /* He signs in again within the grace: two organizers again, and the closed vote stays as it closed. */
    world.ok('cancelErasure', { erasureId: 'erasure-voice', groupIds: [ids.group] }, 'monthly')
    expect(logOf(world)).toEqual([1, 2, 1, 2])
    expect(heldPoll(world.db, 'poll-v')).toEqual(closed)
  })

  it('learns a role a build with the count shut changed only at its next write here: a vote closing between counts the line before (C27.25)', () => {
    /*
     * The release that reads shape 14 serves while this one's upgrade has run
     * (until promotion) and again after a rollback: it writes Players and not
     * the log. Never a leak: one voice still needs three rankings for scores,
     * and two voices show each voice only from two of its own.
     */
    const world = aloneTonight()
    rank(world, 'admin', [people.monthly, people.member])
    rank(world, 'hired', [people.member])
    rank(world, 'dropIn', [people.member])
    const shut = createMockBackend({
      db: world.db,
      now: () => world.now(),
      newId: () => 'unused',
      open: { erasures: true, voiceCount: false },
    })
    world.at('2026-12-11T10:00:00.000Z')
    const promoted = shut.execute(
      'updatePlayer',
      { commandId: 'shut-1', input: { playerId: people.monthly, role: 'admin' } },
      people.admin,
    )
    expect(promoted.status).toBe(204)
    expect(logOf(world)).toEqual([1])
    world.at('2026-12-12T23:00:00.000Z')
    expect(world.backend.closeDuePolls(people.member)).toBe(1)
    const closed = heldPoll(world.db, 'poll-v')
    expect(closed?.kind === 'bestPlayer' ? closed.voices : undefined).toBe('one')
    /* The next write of this build that touches the group's Players adds the line, from then. */
    world.ok('updatePlayer', { playerId: people.member, nickname: 'Bia' }, 'admin')
    expect(logOf(world)).toEqual([1, 2])
    expect(heldPoll(world.db, 'poll-v')).toEqual(closed)
  })

  it('never sends a group its log of organizers', async () => {
    const world = aloneTonight()
    const answered = await world.backend.executeBatch(
      {
        commands: [
          {
            name: 'updatePlayer',
            commandId: 'c-second-organizer',
            input: { playerId: people.monthly, role: 'admin' },
          },
        ],
      },
      people.admin,
    )
    if (answered.status !== 200) throw new Error(JSON.stringify(answered.body))
    const [outcome] = answered.body.outcomes
    if (outcome?.outcome !== 'applied') throw new Error(JSON.stringify(outcome))
    const wroteGroups = outcome.wrote.flatMap((entry) => entry.changed.groups ?? [])
    expect(wroteGroups.length).toBeGreaterThan(0)
    for (const group of wroteGroups)
      expect(Object.keys(group as object)).not.toContain('organizers')
    expect(logOf(world)).toEqual([1, 2])
    for (const as of readers) {
      const groups = (await whole(world, as, core)).rows.groups ?? []
      expect(groups.length, as).toBeGreaterThan(0)
      for (const group of groups)
        expect(Object.keys(group as object), as).not.toContain('organizers')
    }
  })
})

/**
 * A day's poll as the store holds it, its ballot rows folded in: a poll opened
 * since row shape 16 keeps its ballots as rows (C30.11), so this is the
 * reference a sent poll is checked against, whichever way it keeps them.
 */
function heldPoll(db: Harness['db'], id: string): Poll | undefined {
  const stored = db.get('polls', id)
  return stored === undefined ? undefined : pollWithBallots(db, stored)
}
