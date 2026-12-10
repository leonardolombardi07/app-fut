import { describe, expect, it } from 'vitest'
import {
  GroupId,
  Instant,
  LocalDate,
  OpenCallId,
  PlayerCode,
  PlayerId,
  SessionId,
  actions,
  adultFromOf,
  can,
  contactLookups,
  contactRelation,
  evaluateEntry,
  inviteState,
  isMinorOn,
  mayHavePhoto,
  presetFor,
  publicRows,
  trialCompetition,
  networkCardOf,
  playerForOthers,
  reachOf,
  reliabilityOf,
  reviewAccess,
  reviewRefusal,
  ruleForStanding,
  visibleContact,
  type EntryRule,
  type Player,
  type ResourceName,
  type Row,
  type TrustProfile,
} from '../src/index'

/*
 * Trust and minors (architecture.md sections 6, 7, 22 and 26): who may do
 * what by standing, the entry policy, and the one question every rule about a
 * minor asks, `isMinorOn`, which turns false on the day of `adultFrom` with
 * nobody acting.
 */

const today = Instant.parse('2026-12-10T15:00:00.000Z')
const eve = Instant.parse('2027-02-28T23:59:59.000Z')
const birthday = Instant.parse('2027-03-01T00:00:00.000Z')

const adult: Player = {
  id: PlayerId.parse('adult'),
  firstName: 'Ana',
  account: { kind: 'claimed', identityVerified: false },
  ageBand: 'adult',
  contact: {
    whatsapp: { value: '5521987654321', audience: 'groups' },
    phone: { value: '5521987654322', audience: 'nobody' },
    instagram: { value: 'ana', audience: 'network' },
  },
}
/** Born 2009-03-01: a minor today, an adult from 2027-03-01. */
const teen: Player = {
  ...adult,
  id: PlayerId.parse('teen'),
  firstName: 'Teo',
  ageBand: 'teen',
  adultFrom: LocalDate.parse('2027-03-01'),
}

describe('isMinorOn', () => {
  it('turns a minor into an adult on the day of adultFrom, by the date alone', () => {
    expect(isMinorOn(teen, today)).toBe(true)
    expect(isMinorOn(teen, eve)).toBe(true)
    expect(isMinorOn(teen, birthday)).toBe(false)
  })

  it('keeps a minor with no adultFrom a minor, and an adult an adult', () => {
    /* Registered before the day was kept, or nobody gave a birth date. */
    const unknown: Player = { ...adult, ageBand: 'teen' }
    expect(isMinorOn(unknown, Instant.parse('2099-01-01T00:00:00.000Z'))).toBe(true)
    expect(isMinorOn(adult, today)).toBe(false)
  })

  it('treats a withheld age band, served to a stranger, as a minor on every day', () => {
    const withheld: Player = {
      id: PlayerId.parse('withheld'),
      firstName: 'Ana',
      account: { kind: 'withheld' },
      ageBand: 'withheld',
    }
    expect(isMinorOn(withheld, today)).toBe(true)
    expect(isMinorOn(withheld, Instant.parse('2099-01-01T00:00:00.000Z'))).toBe(true)
    expect(mayHavePhoto(withheld, today)).toBe(false)
    expect(visibleContact({ ...withheld, contact: adult.contact }, 'groups', today)).toEqual([])
  })

  it('never makes anyone an adult early when only the year or month is known', () => {
    expect(adultFromOf('2008')).toBe('2026-12-31')
    expect(adultFromOf('2008-06')).toBe('2026-06-30')
    expect(adultFromOf('2008-02-29')).toBe('2026-03-01')
    expect(adultFromOf('2009-03-01')).toBe('2027-03-01')
  })
})

describe('what a minor is never given', () => {
  it('shows a minor no contact, no photo, no reach and no network card, until the day', () => {
    for (const relation of ['groups', 'network'] as const) {
      expect(visibleContact(teen, relation, eve)).toEqual([])
    }
    expect(mayHavePhoto(teen, eve)).toBe(false)
    const reach = {
      viewerGroups: new Set([GroupId.parse('g')]),
      playerGroups: new Set([GroupId.parse('g')]),
      player: teen,
    }
    expect(reachOf({ ...reach, at: eve })).toBeUndefined()
    const network = { attendances: [], sessions: [], vouches: [] }
    expect(networkCardOf(teen, network, eve)).toBeUndefined()

    /* The same rows, a second later. */
    expect(visibleContact(teen, 'network', birthday).map((link) => link.channel)).toEqual([
      'instagram',
    ])
    expect(mayHavePhoto(teen, birthday)).toBe(true)
    expect(reachOf({ ...reach, at: birthday })).toBe('groups')
    expect(networkCardOf(teen, network, birthday)).toBeDefined()
  })

  it('lets only organizers review a minor or read reviews of one', () => {
    const check = {
      player: { id: teen.id, standing: 'member' as const, minor: true },
      sharedSessions: 3,
    }
    expect(reviewRefusal({ ...check, reviewer: { id: adult.id, standing: 'member' } })).toBe(
      'minor',
    )
    expect(reviewRefusal({ ...check, reviewer: { id: adult.id, standing: 'admin' } })).toBeNull()
    expect(reviewAccess({ viewer: 'member', player: teen, reviewers: 9, at: eve })).toEqual({
      kind: 'none',
    })
    expect(reviewAccess({ viewer: 'admin', player: teen, reviewers: 9, at: eve })).toEqual({
      kind: 'everything',
    })
    expect(reviewAccess({ viewer: 'member', player: teen, reviewers: 9, at: birthday })).toEqual({
      kind: 'consensus',
    })
  })

  it('tells others neither the day a minor turns 18 nor a stale age band', () => {
    const seen = playerForOthers(teen, eve)
    expect(seen.adultFrom).toBeUndefined()
    expect(seen.ageBand).toBe('teen')
    expect(playerForOthers(teen, birthday).ageBand).toBe('adult')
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
  /* Started 2026-12-01. */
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
  /** A minor on its first day, an adult today: played it as a minor. */
  const grownUp: Player = {
    ...teen,
    id: PlayerId.parse('grown-up'),
    adultFrom: LocalDate.parse('2026-12-05'),
  }
  const competition = {
    ...trialCompetition(fit.stages, 4),
    players: [adult.id, teen.id, grownUp.id],
  }
  function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
    const rows: { [Key in ResourceName]?: Row<Key>[] } = {
      competitions: [competition],
      players: [adult, teen, grownUp],
    }
    return rows[name] ?? []
  }

  it('names only who was an adult from its first day, and claims no account or age', () => {
    expect(publicRows(visible, competition.id, 'players', today)).toEqual([
      { id: adult.id, firstName: 'Ana', account: { kind: 'withheld' }, ageBand: 'withheld' },
    ])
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
