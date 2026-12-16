import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  CompetitionPoll,
  Group,
  Poll,
  bestOf,
  bestOfServed,
  bestShown,
  competitionPollAsRead,
  competitionVoices,
  GroupId,
  oneVoiceShownBallots,
  pollAsRead,
  voicesAt,
  pollWinner,
  tallyPoll,
  tallyVotes,
  Instant,
  LedgerEntry,
  PaymentClaim,
  caixaSeen,
  hiredDayReads,
  resourceNames,
  OpenCall,
  withApplications,
  Person,
  Player,
  Session,
  groupAsRead,
  hiredDays,
  isGuest,
  personAsRead,
  playerAsRead,
  shownAge,
  readerFrom,
  readsCall,
  readsNetworkCard,
  readsCardPhoto,
  seesRow,
  sessionAsRead,
  type MemberFact,
  type Reader,
  type RowFacts,
} from '../src/index'

/** A ranked poll with its ballots in its array. */
type Kept = Extract<Poll, { kind: 'bestPlayer' }> & {
  ballots: NonNullable<Extract<Poll, { kind: 'bestPlayer' }>['ballots']>
}

/*
 * Who reads what (architecture.md section 10, "Who reads what"): the four
 * read rules, deny by default, as the API applies them to every list, file
 * and change (`apps/api/src/scope.ts`). The people are the section's own:
 * Ana organizes Quinta, Bruno plays there, Carlos was hired once as its
 * keeper from outside, Duda left it, Edu is signed in and plays only in
 * Sabado.
 */

const today = Instant.parse('2026-12-11T12:00:00.000Z')
const quinta = 'g-quinta'
const sabado = 'g-sabado'

const ana: MemberFact = { groupId: quinta, playerId: 'ana', role: 'admin' }
const bruno: MemberFact = { groupId: quinta, playerId: 'bruno', role: 'member' }
const edu: MemberFact = { groupId: sabado, playerId: 'edu', role: 'admin' }
/* Only standing members count; Carlos and Duda are Players of Quinta but members of nothing. */
const members = [ana, bruno, edu]
/* Each Player of Quinta is linked to its Person; the Persons keep the same ids as their first Player. */
const links = [
  { id: 'ana', personId: 'ana' },
  { id: 'bruno', personId: 'bruno' },
  { id: 'carlos~quinta', personId: 'carlos' },
  { id: 'duda', personId: 'duda' },
  { id: 'edu', personId: 'edu' },
]

function readerAs(actor: string, players: string[] = [actor]): Reader {
  return readerFrom({ actor, selves: new Set([actor, ...players]), members, links })
}

const as = {
  ana: readerAs('ana'),
  bruno: readerAs('bruno'),
  carlos: readerAs('carlos', ['carlos~quinta']),
  duda: readerAs('duda'),
  edu: readerAs('edu'),
}
type Who = keyof typeof as
const everyone: Who[] = ['ana', 'bruno', 'carlos', 'duda', 'edu']

function facts(scope: string | null, more: Partial<RowFacts> = {}): RowFacts {
  return {
    scope,
    named: () => new Set(),
    shownPhotoOf: () => undefined,
    avatarOf: () => undefined,
    erasing: () => false,
    caixa: () => ({ entries: new Set(), receipts: new Set() }),
    ...more,
  }
}

/** Who among the five reads a row. */
function readers(resource: string, row: unknown, rowFacts: RowFacts): Who[] {
  return everyone.filter((who) => seesRow(as[who], resource, row, rowFacts))
}

const quintaRow = facts(`g:${quinta}`)

describe('deny by default', () => {
  it('reads nothing that is not a resource, and nothing whose group is gone', () => {
    expect(readers('secrets', { id: 'x' }, quintaRow)).toEqual([])
    expect(readers('sessions', { id: 's' }, facts(null))).toEqual([])
    /* A scope no rule knows (a person's, as a group row would never be). */
    expect(readers('sessions', { id: 's' }, facts('p:bruno'))).toEqual([])
  })
})

describe('rule 1: a group data is read only by its members', () => {
  it('lets the members of Quinta read its days, and nobody else', () => {
    expect(readers('sessions', { id: 's' }, quintaRow)).toEqual(['ana', 'bruno'])
    const seenByAll = { caixa: () => ({ entries: new Set(['l']), receipts: new Set<string>() }) }
    expect(readers('ledger', { id: 'l' }, facts(`g:${quinta}`, seenByAll))).toEqual([
      'ana',
      'bruno',
    ])
  })

  it("sends a review's row to its author and who may see who reviewed whom, never to the rest (C27.6)", () => {
    /* Bruno reviewed Duda: his row is his, and Ana's to answer for. */
    expect(readers('reviews', { id: 'r', reviewerId: 'bruno' }, quintaRow)).toEqual([
      'ana',
      'bruno',
    ])
    /* Ana reviewed Bruno: Bruno reads only the summary, never that it was Ana. */
    expect(readers('reviews', { id: 'r', reviewerId: 'ana' }, quintaRow)).toEqual(['ana'])
  })

  it('sends invite links to who hands them out, never to the rest of the group (C27.7)', () => {
    expect(readers('invites', { id: 'ab12cd34' }, quintaRow)).toEqual(['ana'])
  })

  it('opens ties to who may see them (ties.view) and drafts to who may make them', () => {
    expect(readers('ties', { id: 't' }, quintaRow)).toEqual(['ana'])
    const draft = { id: 'd', context: { kind: 'session', sessionId: 's' } }
    expect(readers('teamDrafts', draft, quintaRow)).toEqual(['ana'])
  })

  it('opens who was let past the entry policy to who sets it (policy.edit), as the subjects do', () => {
    expect(readers('overrides', { id: 'o' }, quintaRow)).toEqual(['ana'])
  })

  it('shows a group to someone outside it only as its face', () => {
    const group = Group.parse({
      id: quinta,
      name: 'Quinta',
      slots: [{ id: 'slot', weekday: 4, startTime: '20:00', venueId: 'v' }],
      monthlyFee: 12000,
      dropInFee: 2500,
      entryPolicy: { kind: 'noDebt' },
      timeZone: 'America/Manaus',
      createdAt: today,
    })
    /* Edu reads it only where a row of his names it (an invitation, say). */
    expect(seesRow(as.edu, 'groups', group, facts(null))).toBe(false)
    expect(seesRow(as.edu, 'groups', group, facts(null, { named: () => new Set([quinta]) }))).toBe(
      true,
    )
    const face = groupAsRead(as.edu, group)
    expect(face.name).toBe('Quinta')
    expect(face.monthlyFee).toBe(0)
    expect(face.entryPolicy).toEqual({ kind: 'open' })
    /* Its usual days are its members' (the owner, 2026-12-11): the face goes without. */
    expect(face.slots).toBeUndefined()
    expect('slots' in face).toBe(false)
    /* Its times are on its own clock, so the face keeps the zone. */
    expect(face.timeZone).toBe('America/Manaus')
    expect(groupAsRead(as.bruno, group)).toEqual(group)
  })
})

describe('rule 2: what is about you is yours', () => {
  it('lets each read their own invitation, payment claim and availability', () => {
    const invitation = { id: 'i', groupId: quinta, playerId: 'edu' }
    /* Ana manages Quinta's roster (rule 1 behind a permission). */
    expect(readers('groupInvitations', invitation, facts(null))).toEqual(['ana', 'edu'])
    const claim = { id: 'c', groupId: quinta, playerId: 'bruno' }
    expect(readers('paymentClaims', claim, facts(null))).toEqual(['ana', 'bruno'])
    const free = { id: 'a', playerId: 'duda' }
    /* A post to the organizers who hire: Ana and Edu manage calls. */
    expect(readers('availabilities', free, facts(null))).toEqual(['ana', 'duda', 'edu'])
    /* Stored under the new name (shape 18, C30.15): the same readers. */
    const named = { id: 'a', personId: 'duda' }
    expect(readers('availabilities', named, facts(null))).toEqual(['ana', 'duda', 'edu'])
  })

  it("opens a line of the log of links to the group's organizers and the person it names", () => {
    /* Edu took Quinta's record of him, then Ana undid it: he is told, Bruno is not. */
    const line = { id: 'l', groupId: quinta, playerId: 'record', personId: 'edu', kind: 'unlinked' }
    expect(readers('playerLinks', line, facts(null))).toEqual(['ana', 'edu'])
    /* A join of two records nobody is linked to: the organizers alone. */
    const join = { id: 'j', groupId: quinta, playerId: 'kept', merged: 'gone', kind: 'joined' }
    expect(readers('playerLinks', join, facts(null))).toEqual(['ana'])
  })

  it('keeps Duda her own Player in the group she left, whole, and Carlos his', () => {
    const duda = Player.parse({
      id: 'duda',
      groupId: quinta,
      personId: 'duda',
      firstName: 'Duda',
      ageBand: 'adult',
      birthDate: '1990-05-01',
      attributes: { pace: { kind: 'simple', value: 70 } },
    })
    expect(seesRow(as.duda, 'players', duda, facts(`g:${quinta}`))).toBe(true)
    expect(playerAsRead(as.duda, duda, today)).toEqual(duda)
    const carlos = Player.parse({
      id: 'carlos~quinta',
      groupId: quinta,
      personId: 'carlos',
      firstName: 'Carlos',
      ageBand: 'adult',
    })
    expect(playerAsRead(as.carlos, carlos, today)).toEqual(carlos)
  })
})

describe('rule 3: what an organizer published is read by everyone', () => {
  it('lets every signed-in person read an open championship and the venue directory', () => {
    expect(readers('competitions', { id: 'k' }, facts('k:k'))).toEqual(everyone)
    expect(readers('matches', { id: 'm' }, facts('k:k'))).toEqual(everyone)
    expect(readers('venues', { id: 'v' }, facts('v:v'))).toEqual(everyone)
  })
})

describe('rule 4: a card for anyone signed in, the profile for a group in common', () => {
  const brunoPerson = Person.parse({
    id: 'bruno',
    firstName: 'Bruno',
    lastName: 'Lima',
    ageBand: 'adult',
    adultFrom: '2008-03-01',
    birthDate: '1990-03-01',
    heightCm: 180,
    code: 'BRUN2345',
    photo: 'photo-bruno',
    identityVerified: true,
    contact: {
      whatsapp: { value: '5521987654321', audience: 'groups' },
      phone: { value: '5521912345678', audience: 'nobody' },
    },
  })
  const namedBruno = facts('p:bruno', { named: () => new Set(['bruno']) })

  it('shows Ana, in a group with Bruno, his profile: contact to its audience, never his code or birthday', () => {
    expect(seesRow(as.ana, 'people', brunoPerson, facts('p:bruno'))).toBe(true)
    const seen = personAsRead(as.ana, brunoPerson, today)
    /* The year and month, enough for his age; the day is his. */
    expect(seen.birthDate).toBe('1990-03')
    expect(shownAge(seen, today)).toBe(36)
    expect(seen.heightCm).toBe(180)
    expect(seen.contact).toEqual({ whatsapp: { value: '5521987654321', audience: 'groups' } })
    expect(seen.code).toBeUndefined()
    expect(seen.adultFrom).toBeUndefined()
    expect(personAsRead(as.bruno, brunoPerson, today)).toEqual(brunoPerson)
  })

  it('shows Edu, in no group with Bruno, only the card, and only where a row of his names Bruno', () => {
    expect(seesRow(as.edu, 'people', brunoPerson, facts('p:bruno'))).toBe(false)
    expect(seesRow(as.edu, 'people', brunoPerson, namedBruno)).toBe(true)
    expect(personAsRead(as.edu, brunoPerson, today)).toEqual({
      id: 'bruno',
      firstName: 'Bruno',
      lastName: 'Lima',
      photo: 'photo-bruno',
      ageBand: 'withheld',
      identityVerified: false,
    })
  })

  it('opens no profile for one day as a hired keeper, in either direction', () => {
    /* Carlos, hired by Quinta, reads Bruno as a card. */
    expect(personAsRead(as.carlos, brunoPerson, today).contact).toBeUndefined()
    expect(personAsRead(as.carlos, brunoPerson, today).birthDate).toBeUndefined()
    /* Bruno reads Carlos's Player of Quinta as a card with Quinta's view of him, never his Person's details. */
    const carlos = Player.parse({
      id: 'carlos~quinta',
      groupId: quinta,
      personId: 'carlos',
      firstName: 'Carlos',
      ageBand: 'adult',
      birthDate: '1985-01-01',
      contact: { whatsapp: { value: '5521911112222', audience: 'groups' } },
      standing: { kind: 'visitor' },
      attributes: { pace: { kind: 'simple', value: 60 } },
    })
    const seen = playerAsRead(as.bruno, carlos, today)
    expect(seen.birthDate).toBeUndefined()
    expect(seen.contact).toBeUndefined()
    expect(seen.ageBand).toBe('withheld')
    expect(seen.attributes).toEqual({ pace: { kind: 'simple', value: 60 } })
    /* The card names no Person, and still never reads as a guest's (P3c): no claim link for him. */
    expect(seen.personId).toBeUndefined()
    expect(isGuest(seen)).toBe(false)
  })

  it('reads as a guest only a Player nobody stands behind, never a card that withholds it (P3c)', () => {
    const guest = Player.parse({
      id: 'fabio',
      groupId: quinta,
      firstName: 'Fabio',
      ageBand: 'adult',
      standing: { kind: 'member', role: 'member', billing: 'monthly', joinedAt: today },
    })
    expect(isGuest(playerAsRead(as.ana, guest, today))).toBe(true)
    expect(isGuest(playerAsRead(as.edu, guest, today))).toBe(false)
  })

  it('reads a card picture only: the shown photo, not the others', () => {
    const named = { named: () => new Set(['bruno']), shownPhotoOf: () => 'photo-bruno' }
    expect(
      seesRow(as.edu, 'photos', { id: 'photo-bruno', playerId: 'bruno' }, facts('p:bruno', named)),
    ).toBe(true)
    expect(
      seesRow(as.edu, 'photos', { id: 'photo-old', playerId: 'bruno' }, facts('p:bruno', named)),
    ).toBe(false)
    expect(
      seesRow(as.ana, 'photos', { id: 'photo-old', playerId: 'bruno' }, facts('p:bruno')),
    ).toBe(true)
  })

  /* A named query hands out cards (the invite's who is going): their faces are fetched one at a time. */
  it('lets one card face be fetched by its id, and no other photo of the same person', () => {
    function shownPhotoOf(playerId: string) {
      return playerId === 'bruno' ? 'photo-bruno' : undefined
    }
    expect(readsCardPhoto({ id: 'photo-bruno', playerId: 'bruno' }, shownPhotoOf)).toBe(true)
    expect(readsCardPhoto({ id: 'photo-old', playerId: 'bruno' }, shownPhotoOf)).toBe(false)
    expect(readsCardPhoto({ id: 'photo-carlos', playerId: 'carlos' }, shownPhotoOf)).toBe(false)
    expect(readsCardPhoto({ id: 'photo-bruno' }, shownPhotoOf)).toBe(false)
  })
})

describe('a birth date: the age to group-mates, the date to who edits it', () => {
  const linked = Player.parse({
    id: 'bruno',
    groupId: quinta,
    personId: 'bruno',
    firstName: 'Bruno',
    ageBand: 'adult',
    birthDate: '1990-03-01',
  })
  const unlinked = Player.parse({
    id: 'gui',
    groupId: quinta,
    firstName: 'Gui',
    ageBand: 'adult',
    birthDate: '1995-07-20',
  })

  it("gives the organizer an unlinked Player's whole date, the record they keep", () => {
    expect(playerAsRead(as.ana, unlinked, today).birthDate).toBe('1995-07-20')
  })

  it("gives a group-mate the year only, and a linked Player's date to its person alone", () => {
    expect(playerAsRead(as.bruno, unlinked, today).birthDate).toBe('1995-07')
    expect(playerAsRead(as.ana, linked, today).birthDate).toBe('1990-03')
    expect(playerAsRead(as.bruno, linked, today).birthDate).toBe('1990-03-01')
  })

  it('shows group-mates the right age, wrong by one at most inside the birthday month', () => {
    const turned18 = Player.parse({ ...linked, birthDate: '2008-03-10' })
    const seen = playerAsRead(as.ana, turned18, today)
    expect(seen.birthDate).toBe('2008-03')
    expect(shownAge(seen, today)).toBe(18)
    /* In the birthday's month the age waits for its last day. */
    const inMonth = Player.parse({ ...linked, birthDate: '2008-12-05' })
    expect(shownAge(playerAsRead(as.ana, inMonth, today), today)).toBe(17)
    expect(shownAge(inMonth, today)).toBe(18)
  })

  it('leaves a date known only to its year or month as it is', () => {
    expect(
      playerAsRead(as.ana, Player.parse({ ...linked, birthDate: '1990' }), today).birthDate,
    ).toBe('1990')
    expect(
      playerAsRead(as.ana, Player.parse({ ...linked, birthDate: '1990-03' }), today).birthDate,
    ).toBe('1990-03')
  })
})

describe('a group assessments and records never leave the group', () => {
  it('cuts a Player of Quinta to its card for anyone outside Quinta, even a teammate elsewhere', () => {
    const brunoInQuinta = Player.parse({
      id: 'bruno',
      groupId: quinta,
      personId: 'bruno',
      firstName: 'Bruno',
      ageBand: 'adult',
      standing: { kind: 'member', role: 'member', billing: 'monthly', joinedAt: today },
      attributes: { pace: { kind: 'simple', value: 70 } },
      playstyles: [],
    })
    for (const who of ['carlos', 'duda', 'edu'] as const) {
      const seen = playerAsRead(as[who], brunoInQuinta, today)
      expect(seen.attributes).toBeUndefined()
      expect(seen.playstyles).toBeUndefined()
      expect(seen.standing).toBeUndefined()
    }
    expect(playerAsRead(as.ana, brunoInQuinta, today).attributes).toEqual(brunoInQuinta.attributes)
  })
})

describe('minors, through isMinorOn', () => {
  it('treats a teen as an adult while age is ignored: their teammates read their contact', () => {
    const teen = Person.parse({
      id: 'bruno',
      firstName: 'Bruno',
      ageBand: 'teen',
      adultFrom: '2027-03-01',
      identityVerified: false,
      contact: { whatsapp: { value: '5521987654321', audience: 'groups' } },
    })
    expect(personAsRead(as.ana, teen, today).contact).toEqual(teen.contact)
    expect(personAsRead(as.ana, teen, today).adultFrom).toBeUndefined()
  })
})

describe('someone hired from outside: the day they play is theirs (rule 2, KeeperView)', () => {
  const day = 's-quinta-1'
  const otherDay = 's-quinta-2'
  function keeperCall(
    status: 'accepted' | 'pending',
    role: 'goalkeeper' | 'outfield' = 'goalkeeper',
  ): OpenCall {
    /* Stored with its array, so held as it is. */
    return withApplications(
      OpenCall.parse({
        id: `call-${role}-${status}`,
        groupId: quinta,
        policy: { kind: 'open' },
        status: 'filled',
        openedAt: today,
        spots: 1,
        kind: 'session',
        sessionId: day,
        role,
        pays: 5000,
        applications: [{ playerId: 'carlos', status, at: today }],
      }),
      [],
    )
  }
  const carlosSelves = new Set(['carlos', 'carlos~quinta'])
  const opened = [{ id: quinta, keeperView: 'day' as const }]
  const carlosOpened = readerFrom({
    actor: 'carlos',
    selves: carlosSelves,
    members,
    links,
    days: hiredDays({
      selves: carlosSelves,
      calls: [keeperCall('accepted')],
      groups: opened,
    }),
  })
  function dayRow(session: string): RowFacts {
    return facts(`g:${quinta}`, { session })
  }

  it("opens a hired player exactly the day's own rows the subjects open him (C27.8)", () => {
    const notHired = readerFrom({ actor: 'carlos', selves: carlosSelves, members, links })
    for (const resource of resourceNames) {
      const row = { id: 'r', context: { kind: 'session', sessionId: day } }
      const gained =
        seesRow(carlosOpened, resource, row, dayRow(day)) &&
        !seesRow(notHired, resource, row, dayRow(day))
      expect(gained, resource).toBe(hiredDayReads.has(resource))
    }
  })

  it('opens a keeper nothing by default, nor anyone a hire not yet accepted', () => {
    const accepted = [keeperCall('accepted')]
    expect(hiredDays({ selves: carlosSelves, calls: accepted, groups: [{ id: quinta }] })).toEqual(
      new Set(),
    )
    expect(
      hiredDays({
        selves: carlosSelves,
        calls: accepted,
        groups: [{ id: quinta, keeperView: 'job' }],
      }),
    ).toEqual(new Set())
    expect(
      hiredDays({ selves: carlosSelves, calls: [keeperCall('pending')], groups: opened }),
    ).toEqual(new Set())
    expect(
      hiredDays({
        selves: carlosSelves,
        calls: [keeperCall('pending', 'outfield')],
        groups: [{ id: quinta }],
      }),
    ).toEqual(new Set())
    /* Someone else's hire opens nothing to Bruno. */
    expect(hiredDays({ selves: new Set(['bruno']), calls: accepted, groups: opened })).toEqual(
      new Set(),
    )
    expect(seesRow(as.carlos, 'sessions', { id: day, groupId: quinta }, dayRow(day))).toBe(false)
  })

  it('opens a player hired for an outfield spot their day always, with no switch', () => {
    for (const groups of [[{ id: quinta }], [{ id: quinta, keeperView: 'job' as const }], opened]) {
      expect(
        hiredDays({ selves: carlosSelves, calls: [keeperCall('accepted', 'outfield')], groups }),
      ).toEqual(new Set([day]))
    }
    /* Hired for one day, not the group's others. */
    const player = readerFrom({
      actor: 'carlos',
      selves: carlosSelves,
      members,
      links,
      days: hiredDays({
        selves: carlosSelves,
        calls: [keeperCall('accepted', 'outfield')],
        groups: [{ id: quinta }],
      }),
    })
    expect(seesRow(player, 'matches', { id: 'm' }, dayRow(day))).toBe(true)
    expect(seesRow(player, 'matches', { id: 'm' }, dayRow(otherDay))).toBe(false)
    expect(seesRow(player, 'ledger', { id: 'l' }, dayRow(day))).toBe(false)
    /* The day's polls are theirs to read and vote in (the owner, 2026-12-11); another day's are not. */
    expect(seesRow(player, 'polls', { id: 'p' }, dayRow(day))).toBe(true)
    expect(seesRow(player, 'polls', { id: 'p' }, dayRow(otherDay))).toBe(false)
  })

  it('opens that day own rows when the group opens them: the day, its matches, teams, answers and polls', () => {
    expect(
      hiredDays({ selves: carlosSelves, calls: [keeperCall('accepted')], groups: opened }),
    ).toEqual(new Set([day]))
    for (const resource of [
      'sessions',
      'matches',
      'matchEvents',
      'teams',
      'attendances',
      'nextMatches',
      'tallies',
      'polls',
    ]) {
      expect(seesRow(carlosOpened, resource, { id: 'r' }, dayRow(day))).toBe(true)
      expect(seesRow(carlosOpened, resource, { id: 'r' }, dayRow(otherDay))).toBe(false)
    }
  })

  it('never opens the group money, assessments, drafts or media, even on that day', () => {
    for (const resource of [
      'ledger',
      'attachments',
      'ties',
      'teamDrafts',
      'attributeChanges',
      'reviews',
      'media',
      'memberships',
      'openCalls',
    ]) {
      expect(seesRow(carlosOpened, resource, { id: 'r' }, dayRow(day))).toBe(false)
    }
    /* The group's other days, and the group itself beyond its face. */
    expect(seesRow(carlosOpened, 'sessions', { id: otherDay }, dayRow(otherDay))).toBe(false)
    expect(carlosOpened.groups.has(quinta)).toBe(false)
  })

  it('shows the day without the court cost, the group money; whole to its members', () => {
    const session = Session.parse({
      id: day,
      groupId: quinta,
      venueId: 'v',
      startsAt: today,
      playersPerTeam: 5,
      matchMinutes: 10,
      courtCost: 30000,
      status: 'scheduled',
    })
    expect(sessionAsRead(carlosOpened, session).courtCost).toBe(0)
    expect(sessionAsRead(carlosOpened, session).startsAt).toBe(session.startsAt)
    expect(sessionAsRead(as.bruno, session)).toEqual(session)
  })
})

describe('named queries: a call and a network card asked for by id', () => {
  const quintaCall = { groupId: quinta, applications: [{ playerId: 'carlos' }] }

  it('reads a call in its group, where it names you, or where the feed offers it', () => {
    function offered() {
      return true
    }
    function never() {
      return false
    }
    expect(everyone.filter((who) => readsCall(as[who], quintaCall, never))).toEqual([
      'ana',
      'bruno',
      'carlos',
    ])
    expect(everyone.filter((who) => readsCall(as[who], quintaCall, offered))).toEqual(everyone)
  })

  it('reads a network card as yourself, in a group in common, or as its applied or posted-to organizer', () => {
    const nothing = { appliedTo: new Set<string>(), posted: false }
    const brunoCard = { id: 'bruno', personId: 'bruno' }
    expect(everyone.filter((who) => readsNetworkCard(as[who], brunoCard, nothing))).toEqual([
      'ana',
      'bruno',
    ])
    /* Carlos played Quinta once as its keeper: no group in common, either way. */
    const carlosCard = { id: 'carlos' }
    expect(everyone.filter((who) => readsNetworkCard(as[who], carlosCard, nothing))).toEqual([
      'carlos',
    ])
    const applied = { appliedTo: new Set([quinta]), posted: false }
    expect(everyone.filter((who) => readsNetworkCard(as[who], carlosCard, applied))).toEqual([
      'ana',
      'carlos',
    ])
    const posted = { appliedTo: new Set<string>(), posted: true }
    expect(everyone.filter((who) => readsNetworkCard(as[who], carlosCard, posted))).toEqual([
      'ana',
      'carlos',
      'edu',
    ])
  })
})

describe("the caixa's rows and receipts (C27.4, C27.5)", () => {
  const at = '2026-12-10T12:00:00.000Z'
  function expense(id: string, paidBy: string, among: string[], attachments: string[]) {
    return LedgerEntry.parse({
      id,
      groupId: quinta,
      at,
      recordedBy: 'ana',
      attachments,
      kind: 'expense',
      category: 'referee',
      amount: 6000,
      paidBy,
      date: '2026-12-10',
      method: 'equal',
      shares: among.map((party) => ({ party, amount: 6000 / among.length })),
    })
  }
  /* Ana and Carlos split a referee, the pot not in it; the pot paid the court; Ana took one back. */
  const ledger = [
    expense('side', 'ana', ['ana', 'carlos~quinta'], ['side-receipt']),
    expense('court', 'pot', ['pot'], ['court-receipt']),
    LedgerEntry.parse({
      id: 'undo',
      groupId: quinta,
      at,
      recordedBy: 'ana',
      kind: 'reversal',
      reversesId: 'side',
    }),
  ]
  const claims = [
    PaymentClaim.parse({
      id: 'claim',
      groupId: quinta,
      playerId: 'bruno',
      amount: 5000,
      attachments: ['pix'],
      at,
      state: 'pending',
    }),
  ]
  function receipt(id: string, uploadedBy: string) {
    return {
      id,
      groupId: quinta,
      name: 'r.jpg',
      contentType: 'image/jpeg',
      size: 1,
      uploadedBy,
      at,
    }
  }
  function sees(
    who: Who,
    resource: 'ledger' | 'attachments',
    row: { id: string },
    visibility = 'spending',
  ) {
    const settings = { recording: 'organizers' as const, visibility: visibility as 'spending' }
    const seen = caixaSeen(as[who], () => settings, ledger, claims)
    return seesRow(as[who], resource, row, facts(`g:${quinta}`, { caixa: () => seen }))
  }

  it('sends an expense between others, its reversal and its receipt to who is in it, never to who sees only the pot', () => {
    expect(sees('ana', 'ledger', { id: 'side' })).toBe(true)
    expect(sees('ana', 'ledger', { id: 'undo' })).toBe(true)
    expect(sees('ana', 'attachments', receipt('side-receipt', 'ana'))).toBe(true)
    expect(sees('bruno', 'ledger', { id: 'side' })).toBe(false)
    expect(sees('bruno', 'ledger', { id: 'undo' })).toBe(false)
    /* The file is downloaded only by who sees this row (`mayReadFile`): Bruno cannot fetch it. */
    expect(sees('bruno', 'attachments', receipt('side-receipt', 'ana'))).toBe(false)
    expect(sees('edu', 'attachments', receipt('side-receipt', 'ana'))).toBe(false)
  })

  it("sends a pot expense's receipt to everyone the expense reaches", () => {
    expect(sees('bruno', 'ledger', { id: 'court' })).toBe(true)
    expect(sees('bruno', 'attachments', receipt('court-receipt', 'ana'))).toBe(true)
    expect(sees('bruno', 'attachments', receipt('court-receipt', 'ana'), 'own')).toBe(false)
    expect(sees('bruno', 'attachments', receipt('side-receipt', 'ana'), 'everything')).toBe(true)
    expect(sees('edu', 'attachments', receipt('court-receipt', 'ana'))).toBe(false)
  })

  it("sends a claim's receipt to the claimant and who manages the caixa, and a lone upload to its uploader", () => {
    expect(sees('bruno', 'attachments', receipt('pix', 'bruno'))).toBe(true)
    expect(sees('ana', 'attachments', receipt('pix', 'bruno'))).toBe(true)
    /* Seeing everyone's entries is not reading another's claim. */
    expect(sees('ana', 'attachments', receipt('pix', 'bruno'), 'own')).toBe(true)
    expect(sees('bruno', 'attachments', receipt('loose', 'bruno'))).toBe(true)
    expect(sees('ana', 'attachments', receipt('loose', 'bruno'))).toBe(false)
  })
})

describe('a ranked poll never shows a single ballot (C27.21, decision 60)', () => {
  const at = '2026-12-14T22:00:00.000Z'
  type Cast = readonly [voterId: string, voice: 'organizer' | 'player', ranking: readonly string[]]
  /** A poll that keeps its ballots in its array, as every one did before C30.11. */
  function poll(ballots: readonly Cast[]): Kept {
    const row = Poll.parse({
      id: 'poll-best',
      sessionId: 'session-1',
      kind: 'bestPlayer',
      status: 'closed',
      ballots: ballots.map(([voterId, voice, ranking]) => ({ voterId, voice, ranking, at })),
    })
    if (row.kind !== 'bestPlayer' || row.ballots === undefined) throw new Error('Not kept')
    return { ...row, ballots: row.ballots }
  }
  function award(ballots: readonly Cast[]): CompetitionPoll {
    return CompetitionPoll.parse({
      id: 'poll-award',
      competitionId: 'cup-1',
      award: 'bestPlayer',
      ballots: poll(ballots).ballots,
    })
  }
  /** Ana is the only organizer who ranked, in a group of two voices; she put Bruno fifth. Bruno and Caio ranked too. */
  const anaAlone: readonly Cast[] = [
    ['ana', 'organizer', ['caio', 'dora', 'eva', 'fabio', 'bruno']],
    ['bruno', 'player', ['caio', 'bruno']],
    ['caio', 'player', ['bruno', 'dora']],
  ]
  /** Two organizers and two players. */
  const twoAndTwo: readonly Cast[] = [
    ['ana', 'organizer', ['caio', 'dora', 'eva', 'fabio', 'bruno']],
    ['gil', 'organizer', ['bruno', 'caio']],
    ['bruno', 'player', ['caio', 'bruno']],
    ['caio', 'player', ['bruno', 'dora']],
  ]
  const readers = ['ana', 'bruno', 'caio', 'dora'] as const
  /** What a result sends besides who is where: any of these lets a ballot be worked back. */
  const detail = /"(score|firsts|parts|weight|ballots)"/

  /** The ranked result as `reader` is sent it, of a day's vote and of a championship's, with two voices. */
  function sent(ballots: readonly Cast[], reader: string) {
    const row = pollAsRead(new Set([reader]), poll(ballots), 'two')
    const cup = competitionPollAsRead(new Set([reader]), award(ballots), 'two')
    return {
      day: row.kind === 'bestPlayer' ? row.result : undefined,
      cup: cup.result,
    }
  }
  /** Who is where in the ranking of every ballot, as the server counts it. */
  function places(ballots: readonly Cast[]) {
    return bestOf(poll(ballots).ballots).standings.map(({ playerId, place }) => ({
      playerId,
      place,
    }))
  }

  it('sends Bruno no "Organizadores: Bruno 5o": the order alone, no part, score, first place or count', () => {
    for (const reader of readers) {
      for (const result of Object.values(sent(anaAlone, reader))) {
        expect(result?.shown, reader).toEqual({
          detail: 'order',
          voices: 'two',
          standings: places(anaAlone),
        })
        expect(JSON.stringify(result?.shown), reader).not.toMatch(detail)
      }
    }
  })

  it("leaves an older tab's result nothing to work her ballot back from, and the same order", () => {
    /* The result as the web app of f849ab12 parses it, frozen here. */
    const OldStanding = z.object({
      playerId: z.string(),
      place: z.number().int().positive(),
      score: z.number().nonnegative(),
      firsts: z.number().nonnegative(),
    })
    const OldPart = z.object({
      voice: z.enum(['organizer', 'player']),
      ballots: z.number().int().nonnegative(),
      weight: z.number().nonnegative(),
      standings: z.array(OldStanding),
    })
    const OldResult = z.object({
      best: z.object({
        standings: z.array(OldStanding),
        parts: z.object({ organizer: OldPart, player: OldPart }),
      }),
    })
    for (const reader of readers) {
      for (const result of Object.values(sent(anaAlone, reader))) {
        const old = OldResult.parse(JSON.parse(JSON.stringify(result)))
        expect(old.best.standings.map(({ playerId, place }) => ({ playerId, place }))).toEqual(
          places(anaAlone),
        )
        expect(old.best.standings.every((row) => row.score === 0 && row.firsts === 0)).toBe(true)
        for (const part of [old.best.parts.organizer, old.best.parts.player]) {
          expect(part).toEqual({ voice: part.voice, ballots: 0, weight: 0, standings: [] })
        }
      }
      /* With two ballots in each voice, the older tab gets what it always got. */
      for (const result of Object.values(sent(twoAndTwo, reader))) {
        expect(OldResult.parse(JSON.parse(JSON.stringify(result))).best).toEqual(
          bestOf(poll(twoAndTwo).ballots),
        )
      }
    }
  })

  it('shows everything as before once every voice has two ballots', () => {
    const best = bestOf(poll(twoAndTwo).ballots)
    for (const reader of readers) {
      for (const result of Object.values(sent(twoAndTwo, reader))) {
        expect(result?.shown, reader).toEqual({ detail: 'full', ...best })
      }
    }
  })

  it('shows the order alone while a voice has fewer than two ballots, none included', () => {
    const playersOnly: readonly Cast[] = [
      ['bruno', 'player', ['caio', 'bruno']],
      ['caio', 'player', ['bruno', 'dora']],
      ['dora', 'player', ['caio']],
    ]
    const twoOrganizersOnePlayer: readonly Cast[] = [...twoAndTwo.slice(0, 3)]
    for (const ballots of [playersOnly, twoOrganizersOnePlayer]) {
      expect(sent(ballots, 'bruno').day?.shown.detail).toBe('order')
      expect(sent(ballots, 'bruno').cup?.shown.detail).toBe('order')
    }
    /* Ana's the only ballot: the order is hers, said without whose it is or how many there are. */
    const hers: readonly Cast[] = [anaAlone[0] ?? ['ana', 'organizer', ['caio']]]
    expect(sent(hers, 'bruno').day?.shown).toEqual({
      detail: 'order',
      voices: 'two',
      standings: ['caio', 'dora', 'eva', 'fabio', 'bruno'].map((playerId, index) => ({
        playerId,
        place: index + 1,
      })),
    })
  })

  it('crowns from the order what the server crowns from every ballot', () => {
    const stored = poll(anaAlone)
    const seen = pollAsRead(new Set(['bruno']), stored, 'two')
    expect(pollWinner(seen)).toBe(pollWinner(stored))
    expect(pollWinner(seen)).not.toBeNull()
    expect(
      bestOfServed(competitionPollAsRead(new Set(['bruno']), award(anaAlone), 'two'), 'two')
        .standings[0]?.playerId,
    ).toBe(pollWinner(stored))
  })
})

describe('a group of fewer than two organizers has one voice (C27.24, decision 68)', () => {
  const at = '2026-12-15T22:00:00.000Z'
  type Cast = readonly [voterId: string, voice: 'organizer' | 'player', ranking: readonly string[]]
  function poll(ballots: readonly Cast[], voices?: 'one' | 'two'): Kept {
    const row = Poll.parse({
      id: 'poll-best',
      sessionId: 'session-1',
      kind: 'bestPlayer',
      status: 'closed',
      ballots: ballots.map(([voterId, voice, ranking]) => ({ voterId, voice, ranking, at })),
      ...(voices === undefined ? {} : { voices }),
    })
    if (row.kind !== 'bestPlayer' || row.ballots === undefined) throw new Error('Not kept')
    return { ...row, ballots: row.ballots }
  }
  /** Ana organizes alone; she put Bruno fifth. Bruno and Caio ranked too. */
  const anaAlone: readonly Cast[] = [
    ['ana', 'organizer', ['caio', 'dora', 'eva', 'fabio', 'bruno']],
    ['bruno', 'player', ['caio', 'bruno']],
    ['caio', 'player', ['bruno', 'dora']],
  ]
  const readers = ['ana', 'bruno', 'caio', 'dora'] as const
  /** What only two voices send: any of these would draw "Organizadores" or "Democracia". */
  const parts = /"(parts|weight|voice)"/

  it("counts Ana's ranking as any player's: one ranking of every ballot, no parts", () => {
    const ballots = poll(anaAlone).ballots
    const shown = bestShown(ballots, 'one')
    if (shown.detail !== 'single') throw new Error(shown.detail)
    expect(shown.ballots).toBe(3)
    expect(JSON.stringify(shown)).not.toMatch(parts)
    /* Every ballot gives 5 to its first and 1 to its fifth: Caio has 5 + 5 + 0 of 15, first on two of three. */
    expect(shown.standings[0]?.playerId).toBe('caio')
    expect(shown.standings[0]?.score).toBeCloseTo(200 / 3)
    expect(shown.standings[0]?.firsts).toBeCloseTo(2 / 3)
    /* Had Ana's ballot weighed as a voice of its own, Bruno would not be second. */
    expect(shown.standings.map((row) => row.playerId).slice(0, 2)).toEqual(['caio', 'bruno'])
    expect(
      bestOf(ballots)
        .standings.map((row) => row.playerId)
        .slice(0, 2),
    ).not.toEqual(['caio', 'bruno'])
  })

  it(`shows the scores from ${String(oneVoiceShownBallots)} ballots in all, the order alone below`, () => {
    const hers = poll(anaAlone.slice(0, 1)).ballots
    expect(bestShown(hers, 'one')).toEqual({
      detail: 'order',
      voices: 'one',
      standings: ['caio', 'dora', 'eva', 'fabio', 'bruno'].map((playerId, index) => ({
        playerId,
        place: index + 1,
      })),
    })
    /* With two, each voter would work out the other's ranking from their own (the owner, 2026-12-15). */
    expect(bestShown(poll(anaAlone.slice(0, 2)).ballots, 'one').detail).toBe('order')
    expect(bestShown(poll(anaAlone).ballots, 'one').detail).toBe('single')
    expect(oneVoiceShownBallots).toBe(3)
  })

  it('sends every reader, Ana included, the same one-voice result of a vote closed with one voice', () => {
    const stored = poll(anaAlone, 'one')
    for (const reader of readers) {
      const seen = pollAsRead(new Set([reader]), stored, 'two')
      if (seen.kind !== 'bestPlayer') throw new Error(reader)
      /* Closed: its own stamp counts, not the voices the group has now. */
      expect(seen.result?.shown, reader).toEqual(bestShown(stored.ballots, 'one'))
      expect(
        (seen.ballots ?? []).every((ballot) => ballot.voterId === reader),
        reader,
      ).toBe(true)
    }
    expect(pollWinner(stored)).toBe('caio')
  })

  it("counts an open vote with the group's voices now, and a closed one with its own", () => {
    function detailOf(row: Poll, voices: 'one' | 'two'): string | undefined {
      const seen = pollAsRead(new Set(['bruno']), row, voices)
      return seen.kind === 'bestPlayer' ? seen.result?.shown.detail : undefined
    }
    const open = { ...poll(anaAlone), status: 'open' as const }
    expect(detailOf(open, 'one')).toBe('single')
    expect(detailOf(open, 'two')).toBe('order')
    /* A vote closed with two voices stays so, whatever the group has become. */
    expect(detailOf(poll(anaAlone, 'two'), 'one')).toBe('order')
    /* A vote closed before the log has no stamp: two voices, as it was counted then (decision A). */
    expect(detailOf(poll(anaAlone), 'one')).toBe('order')
  })

  it('gives an older tab (f849ab12) a one-voice result as a vote no organizer ranked', () => {
    const OldStanding = z.object({
      playerId: z.string(),
      place: z.number().int().positive(),
      score: z.number().nonnegative(),
      firsts: z.number().nonnegative(),
    })
    const OldPart = z.object({
      voice: z.enum(['organizer', 'player']),
      ballots: z.number().int().nonnegative(),
      weight: z.number().nonnegative(),
      standings: z.array(OldStanding),
    })
    const OldResult = z.object({
      best: z.object({
        standings: z.array(OldStanding),
        parts: z.object({ organizer: OldPart, player: OldPart }),
      }),
    })
    const seen = pollAsRead(new Set(['bruno']), poll(anaAlone, 'one'), 'one')
    if (seen.kind !== 'bestPlayer') throw new Error(seen.kind)
    const old = OldResult.parse(JSON.parse(JSON.stringify(seen.result)))
    const shown = bestShown(poll(anaAlone).ballots, 'one')
    expect(old.best.standings).toEqual(shown.standings)
    /* No organizer part to subtract: all of it is the players'. */
    expect(old.best.parts.organizer).toEqual({
      voice: 'organizer',
      ballots: 0,
      weight: 0,
      standings: [],
    })
    expect(old.best.parts.player).toMatchObject({ ballots: 3, weight: 1 })
  })

  it('reads the voices from the log line in force, and two where no line is (never guessed)', () => {
    const log = [
      { at: Instant.parse('2026-01-01T00:00:00.000Z'), count: 1 },
      { at: Instant.parse('2026-06-01T00:00:00.000Z'), count: 2 },
      { at: Instant.parse('2026-09-01T00:00:00.000Z'), count: 1 },
    ]
    expect(voicesAt(log, Instant.parse('2025-12-31T00:00:00.000Z'))).toBe('two')
    expect(voicesAt(log, Instant.parse('2026-03-01T00:00:00.000Z'))).toBe('one')
    expect(voicesAt(log, Instant.parse('2026-06-01T00:00:00.000Z'))).toBe('two')
    expect(voicesAt(log, Instant.parse('2026-12-01T00:00:00.000Z'))).toBe('one')
    expect(voicesAt(undefined, Instant.parse(at))).toBe('two')
    expect(voicesAt([{ at: Instant.parse(at), count: 0 }], Instant.parse(at))).toBe('one')
  })

  it('counts a championship of no group with one voice, and a closed one at its close', () => {
    const finished = {
      groupId: undefined,
      status: 'finished' as const,
      finishedAt: Instant.parse('2026-07-01T00:00:00.000Z'),
      voteClosedAt: undefined,
    }
    const now = Instant.parse('2026-12-15T00:00:00.000Z')
    expect(competitionVoices(finished, undefined, now)).toBe('one')
    const log = [
      { at: Instant.parse('2026-01-01T00:00:00.000Z'), count: 2 },
      { at: Instant.parse('2026-08-01T00:00:00.000Z'), count: 1 },
    ]
    /* Its vote ran out a week after it finished, with two organizers: a later loss changes nothing. */
    expect(
      competitionVoices({ ...finished, groupId: GroupId.parse(quinta) }, { organizers: log }, now),
    ).toBe('two')
    /* Closed by hand after the second left: one voice. */
    expect(
      competitionVoices(
        {
          ...finished,
          groupId: GroupId.parse(quinta),
          voteClosedAt: Instant.parse('2026-08-02T00:00:00.000Z'),
        },
        { organizers: log },
        now,
      ),
    ).toBe('one')
  })

  it("sends the group's log of organizers to nobody", () => {
    const group = Group.parse({
      id: quinta,
      name: 'Quinta',
      slots: [{ id: 'slot', weekday: 4, startTime: '20:00', venueId: 'v' }],
      monthlyFee: 0,
      dropInFee: 0,
      entryPolicy: { kind: 'open' },
      timeZone: 'America/Sao_Paulo',
      createdAt: today,
      organizers: [{ at: today, count: 1 }],
    })
    for (const who of everyone) {
      expect('organizers' in groupAsRead(as[who], group), who).toBe(false)
    }
  })
})

describe('a poll as each reader gets it (C27.9)', () => {
  const at = '2026-12-09T22:00:00.000Z'
  const goal = Poll.parse({
    id: 'poll-goal',
    sessionId: 'session-1',
    kind: 'bestGoal',
    status: 'open',
    votes: [
      { voterId: 'ana', choiceId: 'caio' },
      { voterId: 'bruno', choiceId: 'caio' },
      { voterId: 'caio', choiceId: 'ana' },
    ],
  })
  const best = Poll.parse({
    id: 'poll-best',
    sessionId: 'session-1',
    kind: 'bestPlayer',
    status: 'closed',
    ballots: [
      { voterId: 'ana', voice: 'organizer', ranking: ['caio', 'bruno'], at },
      { voterId: 'bruno', voice: 'player', ranking: ['caio'], at },
      { voterId: 'caio', voice: 'player', ranking: ['bruno', 'ana'], at },
    ],
  })
  const award = CompetitionPoll.parse({
    id: 'poll-award',
    competitionId: 'cup-1',
    award: 'bestPlayer',
    ballots: best.kind === 'bestPlayer' ? best.ballots : [],
  })
  function voters(poll: Poll): string[] {
    return poll.kind === 'bestGoal'
      ? (poll.votes ?? []).map((vote) => vote.voterId)
      : (poll.ballots ?? []).map((ballot) => ballot.voterId)
  }

  it("sends each reader their own vote and everyone's count, never who voted for whom", () => {
    for (const [reader, own] of [
      ['ana', ['ana']],
      ['bruno', ['bruno']],
      ['dora', []],
    ] as const) {
      const selves = new Set<string>([reader])
      const goalSeen = pollAsRead(selves, goal, 'two')
      const bestSeen = pollAsRead(selves, best, 'two')
      expect(voters(goalSeen), reader).toEqual(own)
      expect(voters(bestSeen), reader).toEqual(own)
      const awardSeen = competitionPollAsRead(selves, award, 'two')
      expect(
        (awardSeen.ballots ?? []).map((ballot) => ballot.voterId),
        reader,
      ).toEqual(own)
      /* The count is everyone's, whoever reads it. */
      if (goal.kind === 'bestGoal' && goalSeen.kind === 'bestGoal') {
        expect(goalSeen.result?.tally, reader).toEqual(tallyVotes(goal.votes ?? []))
      }
      if (best.kind === 'bestPlayer' && bestSeen.kind === 'bestPlayer') {
        /* One organizer ranked: the order alone (decision 60). */
        expect(bestSeen.result?.shown, reader).toEqual(bestShown(best.ballots ?? [], 'two'))
        expect(bestSeen.result?.shown.detail, reader).toBe('order')
        expect(awardSeen.result?.shown, reader).toEqual(bestShown(best.ballots ?? [], 'two'))
      }
    }
  })

  it("crowns and counts on the device what the server counted, not the reader's own pick", () => {
    const seen = pollAsRead(new Set(['caio']), best, 'two')
    /* Caio's own ballot puts Bruno first; everyone's puts Caio first. */
    expect(pollWinner(seen)).toBe('caio')
    expect(pollWinner(seen)).toBe(pollWinner(best))
    const goalSeen = pollAsRead(new Set(['caio']), goal, 'two')
    expect(goalSeen.kind === 'bestGoal' ? tallyPoll(goalSeen) : []).toEqual([
      { choiceId: 'caio', votes: 2 },
      { choiceId: 'ana', votes: 1 },
    ])
    expect(
      bestOfServed(competitionPollAsRead(new Set(['caio']), award, 'two'), 'two').standings[0]
        ?.playerId,
    ).toBe('caio')
  })

  it('parses as a row, and an older reader without the count still parses it', () => {
    const seen = pollAsRead(new Set(['ana']), best, 'two')
    expect(Poll.parse(JSON.parse(JSON.stringify(seen)))).toEqual(seen)
    const older: Record<string, unknown> = { ...seen }
    delete older.result
    expect(Poll.safeParse(older).success).toBe(true)
  })
})
