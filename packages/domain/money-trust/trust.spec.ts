import { describe, expect, it } from 'vitest'
import {
  BirthDate,
  GroupId,
  Instant,
  LocalDate,
  OpenCallId,
  PersonId,
  PlayerCode,
  PlayerId,
  SessionId,
  Slug,
  accountFactsOf,
  actions,
  can,
  contactLookups,
  contactRelation,
  evaluateEntry,
  inviteState,
  isMinorOn,
  joinWayOf,
  mayHavePhoto,
  presetFor,
  competitionAt,
  publicResources,
  publicRows,
  trialCompetition,
  networkCardOf,
  organizerMayUnlink,
  playerForOthers,
  reachOf,
  reliabilityOf,
  reviewAccess,
  reviewRefusal,
  ruleForStanding,
  shownAge,
  signUpAgeOf,
  trustProfileOf,
  unlinkDaysLeft,
  visibleContact,
  type EntryRule,
  type Player,
  type ResourceName,
  type Row,
  type TrustProfile,
} from '../src/index'

/*
 * Trust and age (architecture.md sections 6, 7, 22 and 26): who may do what
 * by standing, the entry policy, and age, which is ignored (C24.2): the one
 * question every rule about a minor asks, `isMinorOn`, names nobody, so
 * someone recorded as a minor gets what an adult gets.
 */

const today = Instant.parse('2026-12-10T15:00:00.000Z')

const adult: Player = {
  id: PlayerId.parse('adult'),
  firstName: 'Ana',
  ageBand: 'adult',
  contact: {
    whatsapp: { value: '5521987654321', audience: 'groups' },
    phone: { value: '5521987654322', audience: 'nobody' },
    instagram: { value: 'ana', audience: 'network' },
  },
}
/** Recorded as a minor (C20.10): turns 18 on 2027-03-01, by the date the row keeps. */
const teen: Player = {
  ...adult,
  id: PlayerId.parse('teen'),
  firstName: 'Teo',
  ageBand: 'teen',
  adultFrom: LocalDate.parse('2027-03-01'),
  birthDate: BirthDate.parse('2010-05-01'),
}
/** Recorded as a minor before any date was kept, as production's minors are. */
const legacyTeen: Player = { ...adult, id: PlayerId.parse('legacy'), ageBand: 'teen' }

describe('age is ignored', () => {
  it('treats nobody as a minor, whatever the row records', () => {
    for (const player of [adult, teen, legacyTeen]) {
      expect(isMinorOn(player, today)).toBe(false)
      expect(isMinorOn(player, Instant.parse('2010-01-01T00:00:00.000Z'))).toBe(false)
    }
  })

  it('gives someone recorded as a minor what it gives an adult', () => {
    for (const player of [teen, legacyTeen]) {
      expect(visibleContact(player, 'network', today).map((link) => link.channel)).toEqual([
        'instagram',
      ])
      expect(mayHavePhoto(player, today)).toBe(true)
      const reach = {
        viewerGroups: new Set([GroupId.parse('g')]),
        playerGroups: new Set([GroupId.parse('g')]),
        player,
        at: today,
      }
      expect(reachOf(reach)).toBe('groups')
      const network = { attendances: [], sessions: [], vouches: [] }
      expect(networkCardOf(player, accountFactsOf(undefined), network, today)).toBeDefined()
      expect(reviewAccess({ viewer: 'member', player, reviewers: 9, at: today })).toEqual({
        kind: 'consensus',
      })
      const check = {
        player: { id: player.id, standing: 'member' as const, minor: isMinorOn(player, today) },
        sharedSessions: 3,
      }
      expect(reviewRefusal({ ...check, reviewer: { id: adult.id, standing: 'member' } })).toBe(null)
    }
    expect(shownAge(teen, today)).toBe(16)
  })

  it('keeps the rule for whoever is a minor written, for an age rule to come back to', () => {
    const check = {
      player: { id: teen.id, standing: 'member' as const, minor: true },
      sharedSessions: 3,
    }
    expect(reviewRefusal({ ...check, reviewer: { id: adult.id, standing: 'member' } })).toBe(
      'minor',
    )
    expect(reviewRefusal({ ...check, reviewer: { id: adult.id, standing: 'admin' } })).toBeNull()
  })

  it('lets any age sign up, recording the band the date gives', () => {
    expect(signUpAgeOf(BirthDate.parse('2000-01-01'), today)).toBe('adult')
    expect(signUpAgeOf(BirthDate.parse('2016-01-01'), today)).toBe('teen')
    expect(signUpAgeOf(BirthDate.parse('2026-12-11'), today)).toBe('implausible')
    expect(signUpAgeOf(BirthDate.parse('2016'), today)).toBe('implausible')
  })

  it("tells others no one's adultFrom, and keeps the band as recorded", () => {
    const seen = playerForOthers(teen)
    expect(seen.adultFrom).toBeUndefined()
    expect(seen.ageBand).toBe('teen')
  })
})

describe('who has an account: the Person, never the Player (P3c)', () => {
  /* A Player holds no account of its own (P3d): only a Person behind it says one. */
  const stale: Player = adult
  const network = { attendances: [], sessions: [], vouches: [] }
  const none = { vouched: false, games: 0, history: [], balance: 0 }

  it('reads no account and no verified identity without a Person behind the Player', () => {
    expect(accountFactsOf(undefined)).toEqual({ claimed: false, identityVerified: false })
    expect(networkCardOf(stale, accountFactsOf(undefined), network, today)).toMatchObject({
      phone: false,
      identity: false,
    })
    expect(trustProfileOf({ account: accountFactsOf(undefined), ...none })).toMatchObject({
      phone: false,
      identity: false,
    })
    /* Nobody to ask: a guest is added at once. */
    expect(joinWayOf(stale)).toBe('now')
  })

  it("reads a verified identity from the Person's word alone", () => {
    const unverified = accountFactsOf({ identityVerified: false })
    expect(unverified).toEqual({ claimed: true, identityVerified: false })
    expect(networkCardOf(stale, unverified, network, today)).toMatchObject({
      phone: true,
      identity: false,
    })
    const verified = accountFactsOf({ identityVerified: true })
    expect(trustProfileOf({ account: verified, ...none })).toMatchObject({
      phone: true,
      identity: true,
    })
    /* Someone with a Person is asked, never added. */
    expect(joinWayOf({ personId: PersonId.parse('person') })).toBe('invitation')
  })
})

describe('contact', () => {
  it('shows each channel to its own audience, and all of them to the player', () => {
    expect(visibleContact(adult, 'self', today).map((link) => link.channel)).toEqual([
      'whatsapp',
      'phone',
      'instagram',
    ])
    expect(visibleContact(adult, 'groups', today).map((link) => link.channel)).toEqual([
      'whatsapp',
      'instagram',
    ])
    expect(visibleContact(adult, 'network', today).map((link) => link.channel)).toEqual([
      'instagram',
    ])
  })

  it('counts a booking as playing together only while its pelada is ahead or live', () => {
    const groupId = GroupId.parse('g')
    const keeper = PlayerId.parse('keeper')
    const organizer = PlayerId.parse('organizer')
    const sessionId = SessionId.parse('s')
    function relationWhen(status: string) {
      const lookups = contactLookups({
        memberships: [{ playerId: organizer, groupId }],
        attendances: [
          { playerId: keeper, sessionId, answer: 'in', booked: OpenCallId.parse('call') },
        ],
        sessions: [{ id: sessionId, groupId, status }],
      })
      return contactRelation({ viewerId: keeper, playerId: organizer, ...lookups })
    }
    expect(relationWhen('scheduled')).toBe('groups')
    expect(relationWhen('live')).toBe('groups')
    expect(relationWhen('finished')).toBe('network')
    expect(relationWhen('cancelled')).toBe('network')
  })
})

describe('finding people', () => {
  it('finds a stranger only by their own code', () => {
    const code = PlayerCode.parse('ABCD2345')
    const stranger = { ...adult, code }
    const input = {
      viewerGroups: new Set([GroupId.parse('mine')]),
      playerGroups: new Set([GroupId.parse('theirs')]),
      player: stranger,
      at: today,
    }
    expect(reachOf(input)).toBeUndefined()
    expect(reachOf({ ...input, code })).toBe('code')
    expect(reachOf({ ...input, code: PlayerCode.parse('ZZZZ9999') })).toBeUndefined()
  })
})

describe('permissions', () => {
  it('gives organizers every action, members and guests only answering and adding media', () => {
    for (const action of actions) expect(can('admin', action)).toBe(true)
    for (const standing of ['member', 'guest'] as const) {
      expect(actions.filter((action) => can(standing, action))).toEqual([
        'session.answer',
        'media.add',
      ])
    }
    expect(actions.filter((action) => can('outsider', action))).toEqual([])
  })

  it('keeps ties, who reviewed whom and the caixa to organizers', () => {
    for (const action of ['ties.view', 'ties.edit', 'reviews.view', 'ledger.edit'] as const) {
      expect(can('member', action)).toBe(false)
      expect(can('guest', action)).toBe(false)
    }
  })
})

describe('entry policy', () => {
  const profile: TrustProfile = {
    phone: true,
    identity: false,
    vouched: true,
    games: 4,
    reliability: 90,
    hasDebt: false,
  }
  const policy: EntryRule = {
    kind: 'all',
    rules: [
      {
        kind: 'any',
        rules: [
          { kind: 'signal', signal: 'identity' },
          { kind: 'signal', signal: 'vouched' },
        ],
      },
      { kind: 'minGames', games: 10 },
      { kind: 'minReliability', percent: 85 },
    ],
  }

  it('reports exactly the rules that are not met', () => {
    expect(evaluateEntry(policy, profile)).toEqual({
      allowed: false,
      unmet: [{ kind: 'minGames', games: 10 }],
    })
    expect(evaluateEntry(policy, { ...profile, games: 12 })).toEqual({ allowed: true })
    expect(evaluateEntry({ kind: 'noDebt' }, { ...profile, hasDebt: true })).toEqual({
      allowed: false,
      unmet: [{ kind: 'noDebt' }],
    })
  })

  it('binds guests and outsiders to all of it, members to the debt rule only, admins to nothing', () => {
    expect(ruleForStanding(policy, 'guest')).toBe(policy)
    expect(ruleForStanding(policy, 'outsider')).toBe(policy)
    expect(ruleForStanding(policy, 'member')).toEqual({ kind: 'open' })
    const withDebt: EntryRule = { kind: 'all', rules: [policy, { kind: 'noDebt' }] }
    expect(ruleForStanding(withDebt, 'member')).toEqual({ kind: 'noDebt' })
    expect(ruleForStanding(withDebt, 'admin')).toEqual({ kind: 'open' })
  })

  it('does not hold a missing history against a newcomer', () => {
    const rule: EntryRule = { kind: 'minReliability', percent: 85 }
    expect(evaluateEntry(rule, { ...profile, reliability: null })).toEqual({ allowed: true })
    expect(evaluateEntry(rule, { ...profile, reliability: 50 }).allowed).toBe(false)
    expect(reliabilityOf([])).toBeNull()
    expect(reliabilityOf([{ showedUp: true }, { showedUp: true }, { showedUp: false }])).toBe(67)
  })
})

describe("a public championship's page", () => {
  const fit = presetFor('league', 4, {
    league: 'Liga',
    groups: 'Grupos',
    knockout: 'Mata',
    playoff: 'Play',
    final: 'Final',
    swiss: 'Suico',
    doubleElimination: 'Dupla',
  })
  if (!fit.fits) throw new Error('A league of four fits')
  /** Recorded as a minor, with a code to be found by. */
  const coded: Player = { ...legacyTeen, firstName: 'Gui', code: PlayerCode.parse('ABCD2345') }
  const competition = {
    ...trialCompetition(fit.stages, 4),
    players: [adult.id, teen.id, coded.id],
  }
  function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
    const rows: { [Key in ResourceName]?: Row<Key>[] } = {
      competitions: [competition],
      players: [adult, teen, coded],
    }
    return rows[name] ?? []
  }

  it('names everyone it names, at any age, and gives nothing to reach them by', () => {
    const rows = publicRows(visible, competition.id, 'players') as Player[]
    expect(rows.map((row) => [row.id, row.firstName])).toEqual([
      [adult.id, 'Ana'],
      [teen.id, 'Teo'],
      [coded.id, 'Gui'],
    ])
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(['ageBand', 'firstName', 'id'])
      expect(row.ageBand).toBe('withheld')
    }
  })

  it('lets a stranger reach a named person only through person search', () => {
    const stranger = {
      viewerGroups: new Set([GroupId.parse('other')]),
      playerGroups: new Set([GroupId.parse('g')]),
      player: coded,
      at: today,
    }
    expect(reachOf(stranger)).toBeUndefined()
    expect(reachOf({ ...stranger, code: PlayerCode.parse('ABCD2345') })).toBe('code')
  })

  it("opens a group's championship only once its organizer publishes it (an address)", () => {
    const group = GroupId.parse('g')
    function seen(row: Row<'competitions'>) {
      return function visibleOf<Name extends ResourceName>(name: Name): Row<Name>[] {
        const rows: { [Key in ResourceName]?: Row<Key>[] } = {
          competitions: [row],
          players: [adult, teen, coded],
        }
        return rows[name] ?? []
      }
    }
    /* Created, not published: no way in finds it, its id included. */
    const created = { ...competition, groupId: group }
    expect(competitionAt(seen(created), created.id)).toBeUndefined()
    for (const resource of publicResources) {
      expect(publicRows(seen(created), created.id, resource), resource).toEqual([])
    }
    /* Published: by its address and by its id. */
    const published = { ...created, slug: Slug.parse('copa-do-bairro') }
    expect(competitionAt(seen(published), 'copa-do-bairro')?.id).toBe(created.id)
    expect(competitionAt(seen(published), created.id)?.id).toBe(created.id)
    /* The address taken away: shut again, the address it had included. */
    const unpublished = { ...created, formerSlugs: [Slug.parse('copa-do-bairro')] }
    expect(competitionAt(seen(unpublished), 'copa-do-bairro')).toBeUndefined()
    expect(competitionAt(seen(unpublished), created.id)).toBeUndefined()
    /* An open championship, of no group, is public from the start. */
    expect(competitionAt(seen(competition), competition.id)?.id).toBe(competition.id)
  })
})

describe('invite links', () => {
  const expiresAt = Instant.parse('2026-12-17T15:00:00.000Z')

  it('close when they expire or are used up, at the instant itself', () => {
    expect(inviteState({ maxUses: 2, uses: 1, expiresAt }, today)).toBe('open')
    expect(inviteState({ maxUses: 2, uses: 2, expiresAt }, today)).toBe('exhausted')
    expect(inviteState({ maxUses: 2, uses: 0, expiresAt }, expiresAt)).toBe('expired')
    expect(inviteState({ maxUses: null, uses: 999, expiresAt }, today)).toBe('open')
  })
})

describe("undoing a link (Person and Player; owner's decisions of 2026-12-12)", () => {
  const linkedAt = Instant.parse('2026-12-01T12:00:00.000Z')

  it("is an organizer's for 30 days, counted in whole days left, then the person's alone", () => {
    expect(organizerMayUnlink(linkedAt, Instant.parse('2026-12-01T12:00:00.000Z'))).toBe(true)
    expect(unlinkDaysLeft(linkedAt, Instant.parse('2026-12-01T12:00:00.000Z'))).toBe(30)
    expect(unlinkDaysLeft(linkedAt, Instant.parse('2026-12-19T13:00:00.000Z'))).toBe(12)
    expect(organizerMayUnlink(linkedAt, Instant.parse('2026-12-31T12:00:00.000Z'))).toBe(true)
    expect(organizerMayUnlink(linkedAt, Instant.parse('2026-12-31T12:00:01.000Z'))).toBe(false)
    expect(unlinkDaysLeft(linkedAt, Instant.parse('2027-01-05T12:00:00.000Z'))).toBe(0)
    /* No date kept: an organizer may not undo it. */
    expect(organizerMayUnlink(undefined, linkedAt)).toBe(false)
    expect(unlinkDaysLeft(undefined, linkedAt)).toBeUndefined()
  })
})
