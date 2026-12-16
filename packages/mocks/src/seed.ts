import {
  Ballot,
  Attachment,
  Booking,
  Club,
  VenueMedia,
  Photo,
  Media,
  MediaFile,
  MediaNote,
  AttributeChange,
  overallOf,
  Attendance,
  Pool,
  Competition,
  calendarDay,
  addDays,
  LocalDateTime,
  Group,
  Instant,
  Invite,
  LedgerEntry,
  PaymentClaim,
  PlayerLink,
  LogEntry,
  Match,
  MatchEvent,
  NextMatchPlan,
  TeamDraft,
  type Membership,
  NoticesSeen,
  OpenCall,
  PlayerAvailability,
  Review,
  Person as PersonRow,
  Player,
  type Playstyles,
  PolicyOverride,
  GroupInvitation,
  playerCodeFrom,
  Poll,
  CompetitionPoll,
  Ruling,
  Series,
  Session,
  SessionTally,
  SessionTeam,
  TeamColours,
  TeamId,
  Tie,
  Venue,
  VenueChange,
  Vouch,
  arrangeLineup,
  balanceTeams,
  birthDateOf,
  championshipOf,
  defaultSettings,
  emptyLineup,
  groupValue,
  groupsFor,
  lineOf,
  presetFor,
  isTableStage,
  type KickOutcome,
  proposeNextMatches,
  withLoansMarked,
  reconcile,
  setDetail,
  setGroup,
  skillScore,
  startersOf,
  PlayerId,
  type AttributeGroup,
  Attributes,
  type AttributeName,
  type PaletteName,
  teamPalette,
  type Lineup,
  type Line,
  type Position,
  type PresetId,
  type TeamSheet,
  type TeamSize,
  defaultRotationRules,
  resourceNames,
  pollClosesAt,
} from '@repo/domain'
import { z } from 'zod'
import { macacosIds, seedIds } from './ids'
import { createMacacosSeed } from './macacos/seed'
import { createMediaSeed } from './media-seed'
import { createVenueSeed } from './venue-seed'
import { createDb } from './db'
import { seedPeople, type SeedSomeone } from './seed-people'
import { startOrganizerLogs, voicesOfGroupAt } from './organizers'
import { spreadOverall, storeOveralls } from './stored-overall'

/*
 * One seed scenario: a Thursday pelada in Rio with history, money, a small
 * championship and network activity. Ids are fixed and all dates derive from
 * `now`, so the same `now` always produces the same data.
 */

export const Seed = z.object({
  players: z.array(Player),
  /* Who someone is, a Person for each account (docs/design/person-player.md, `seed-people.ts`). */
  people: z.array(PersonRow),
  venues: z.array(Venue),
  venueChanges: z.array(VenueChange),
  clubs: z.array(Club),
  bookings: z.array(Booking),
  venueMedia: z.array(VenueMedia),
  groups: z.array(Group),
  attributeChanges: z.array(AttributeChange),
  invites: z.array(Invite),
  sessions: z.array(Session),
  attendances: z.array(Attendance),
  teams: z.array(SessionTeam),
  /* No day is seeded with something said about its next match. */
  nextMatches: z.array(NextMatchPlan).default([]),
  /* No day is seeded with drafts of its teams. */
  teamDrafts: z.array(TeamDraft).default([]),
  tallies: z.array(SessionTally),
  ties: z.array(Tie),
  matches: z.array(Match),
  matchEvents: z.array(MatchEvent),
  ledger: z.array(LedgerEntry),
  /* Optional so a store saved before claims existed still loads. */
  paymentClaims: z.array(PaymentClaim).default([]),
  pools: z.array(Pool),
  attachments: z.array(Attachment),
  photos: z.array(Photo),
  mediaFiles: z.array(MediaFile),
  media: z.array(Media),
  mediaNotes: z.array(MediaNote),
  competitions: z.array(Competition),
  rulings: z.array(Ruling),
  competitionLog: z.array(LogEntry),
  noticesSeen: z.array(NoticesSeen),
  series: z.array(Series),
  polls: z.array(Poll),
  competitionPolls: z.array(CompetitionPoll),
  vouches: z.array(Vouch),
  openCalls: z.array(OpenCall),
  availabilities: z.array(PlayerAvailability),
  reviews: z.array(Review),
  overrides: z.array(PolicyOverride),
  /* Nobody is seeded as invited: one tap in the add-player form makes one. */
  groupInvitations: z.array(GroupInvitation).default([]),
  /* Nobody is seeded as linked by hand: each line comes from a link, an unlink or a join. */
  playerLinks: z.array(PlayerLink).default([]),
  /* Every seeded poll keeps its ballots in its array (shape 15): no ballot row. */
  ballots: z.array(Ballot).default([]),
})
export type Seed = z.infer<typeof Seed>
export type SeedInput = z.input<typeof Seed>

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
/** Brazil has had no daylight saving time since 2019. */
const brtOffset = -3 * hour

function iso(time: number): string {
  return new Date(time).toISOString()
}

/** The next Thursday at 21:00 in Rio that has not started yet. */
function nextKickoff(now: number): number {
  const local = new Date(now + brtOffset)
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  const kickoffToday = midnight + 21 * hour - brtOffset
  let daysAhead = (4 - local.getUTCDay() + 7) % 7
  if (daysAhead === 0 && now >= kickoffToday) daysAhead = 7
  return kickoffToday + daysAhead * day
}

/** Small deterministic generator so the history looks organic but never changes. */
function createRandom(seed: number): () => number {
  let state = seed
  return function next() {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state / 4_294_967_296
  }
}

type Person = {
  key: string
  name: string
  nickname?: string
  position: Position
  rating: number
  billing: 'monthly' | 'dropIn' | 'hired'
  role?: 'admin' | 'guest'
  account?: 'guest' | 'verified'
  invitedBy?: string
}

const squad: Person[] = [
  {
    key: 'leo',
    name: 'Leonardo Lima',
    nickname: 'Léo',
    position: 'centralMidfielder',
    rating: 4,
    billing: 'monthly',
    role: 'admin',
    account: 'verified',
  },
  {
    key: 'pedro',
    name: 'Pedro Henrique',
    nickname: 'Pedro',
    position: 'secondStriker',
    rating: 4.5,
    billing: 'monthly',
    account: 'verified',
  },
  {
    key: 'joao',
    name: 'João Batista',
    nickname: 'João',
    position: 'goalkeeper',
    rating: 3.5,
    billing: 'monthly',
  },
  {
    key: 'marcos',
    name: 'Marcos Vinícius',
    nickname: 'Sombra',
    position: 'centreBack',
    rating: 4,
    billing: 'monthly',
  },
  {
    key: 'rafa',
    name: 'Rafael Souza',
    nickname: 'Rafa',
    position: 'rightMidfielder',
    rating: 3.5,
    billing: 'monthly',
  },
  { key: 'bruno', name: 'Bruno Carvalho', position: 'rightBack', rating: 3, billing: 'monthly' },
  { key: 'caio', name: 'Caio Mendes', position: 'striker', rating: 4, billing: 'monthly' },
  {
    key: 'diego',
    name: 'Diego Ramos',
    position: 'defensiveMidfielder',
    rating: 3,
    billing: 'dropIn',
  },
  {
    key: 'edu',
    name: 'Eduardo Pires',
    nickname: 'Edu',
    position: 'leftBack',
    rating: 2.5,
    billing: 'monthly',
  },
  { key: 'felipe', name: 'Felipe Castro', position: 'rightWinger', rating: 3.5, billing: 'dropIn' },
  {
    key: 'gabriel',
    name: 'Gabriel Nunes',
    nickname: 'Gabi',
    position: 'attackingMidfielder',
    rating: 5,
    billing: 'monthly',
    account: 'verified',
  },
  { key: 'hugo', name: 'Hugo Almeida', position: 'centreBack', rating: 3, billing: 'monthly' },
  {
    key: 'igor',
    name: 'Igor Teixeira',
    position: 'leftMidfielder',
    rating: 2.5,
    billing: 'dropIn',
  },
  {
    key: 'juca',
    name: 'José Carlos',
    nickname: 'Juca',
    position: 'leftWinger',
    rating: 3,
    billing: 'monthly',
  },
  {
    key: 'lucas',
    name: 'Lucas Moreira',
    position: 'centralMidfielder',
    rating: 3.5,
    billing: 'monthly',
  },
  { key: 'matheus', name: 'Matheus Rocha', position: 'centreBack', rating: 4, billing: 'dropIn' },
  {
    key: 'nando',
    name: 'Fernando Dias',
    nickname: 'Nando',
    position: 'striker',
    rating: 2,
    billing: 'monthly',
  },
  {
    key: 'tiago',
    name: 'Tiago Barros',
    position: 'goalkeeper',
    rating: 4.5,
    billing: 'hired',
    account: 'verified',
  },
  {
    key: 'vini',
    name: 'Vinícius',
    nickname: 'Vini',
    position: 'rightWinger',
    rating: 3,
    billing: 'dropIn',
    role: 'guest',
    /* The guest persona signs in, so he is a Person like every account (a guest's role, not a guest's account). */
    invitedBy: 'pedro',
  },
]

/** People from other groups, seen only through discovery. */
const outsiders: Person[] = [
  {
    key: 'wesley',
    name: 'Wesley Santos',
    position: 'goalkeeper',
    rating: 4,
    billing: 'hired',
    account: 'verified',
  },
  {
    key: 'yuri',
    name: 'Yuri Lopes',
    position: 'attackingMidfielder',
    rating: 3.5,
    billing: 'dropIn',
  },
  {
    key: 'ze',
    name: 'José Maria',
    nickname: 'Zé',
    position: 'leftBack',
    rating: 3,
    billing: 'dropIn',
    account: 'guest',
  },
  {
    key: 'renan',
    name: 'Renan Albuquerque',
    position: 'striker',
    rating: 4,
    billing: 'dropIn',
    account: 'verified',
  },
  { key: 'otavio', name: 'Otávio Prates', position: 'goalkeeper', rating: 3.5, billing: 'hired' },
  {
    key: 'davi',
    name: 'Davi Nogueira',
    nickname: 'Davizinho',
    position: 'rightMidfielder',
    rating: 3,
    billing: 'dropIn',
  },
  { key: 'kaua', name: 'Kauã Ribeiro', position: 'leftWinger', rating: 3, billing: 'dropIn' },
]

function pid(key: string): string {
  return `player-${key}`
}

/** Renan's Player in the group as its visitor: his Person's id is `pid('renan')`. */
const visitorId = `${pid('renan')}~${seedIds.group}`

/**
 * People with an account and nothing else: no group, no pelada, no history.
 * What the app is to someone on their first day.
 */
const newcomers: Person[] = [
  { key: 'nina', name: 'Nina Carvalho', position: 'rightWinger', rating: 3, billing: 'dropIn' },
]

const countries: Record<string, string> = {
  gabriel: 'AR',
  tiago: 'PT',
  marcos: 'UY',
  diego: 'CL',
  matheus: 'AO',
  leo: 'BR',
  pedro: 'BR',
  joao: 'BR',
  rafa: 'BR',
  bruno: 'BR',
  caio: 'BR',
  edu: 'BR',
  lucas: 'BR',
  juca: 'BR',
  hugo: 'BR',
  yuri: 'BR',
}

/** What some players said about themselves. The rest left it blank, as most will. */
const facts: Partial<Record<string, Partial<z.input<typeof Player>>>> = {
  rafa: {
    foot: 'right',
    weakFoot: 4,
    heightCm: 176,
    weightKg: 77,
    otherPositions: ['rightWinger', 'centralMidfielder'],
  },
  leo: {
    foot: 'left',
    weakFoot: 2,
    heightCm: 181,
    weightKg: 82,
    /* The organizer: a hired goalkeeper reaches him on WhatsApp. Numbers and handles are invented. */
    contact: {
      whatsapp: { value: '5521990000101', audience: 'groups' },
      instagram: { value: 'leo.quinta', audience: 'network' },
    },
  },
  pedro: {
    foot: 'both',
    heightCm: 172,
    otherPositions: ['striker', 'attackingMidfielder'],
    skillMoves: 4,
    club: 'Aterro FC',
    contact: { instagram: { value: 'pedrohenrique.fut', audience: 'groups' } },
  },
  tiago: {
    contact: {
      whatsapp: { value: '5521990000202', audience: 'network' },
      phone: { value: '5521990000202', audience: 'groups' },
      instagram: { value: 'tiago.goleiro', audience: 'network' },
    },
  },
  wesley: {
    foot: 'right',
    heightCm: 186,
    contact: {
      whatsapp: { value: '5521990000303', audience: 'network' },
      instagram: { value: 'wesleygk', audience: 'network' },
    },
  },
  otavio: {
    heightCm: 183,
    contact: { whatsapp: { value: '5521990000404', audience: 'network' } },
  },
  davi: { contact: { instagram: { value: 'davizinho10', audience: 'network' } } },
  yuri: { contact: { whatsapp: { value: '5521990000505', audience: 'groups' } } },
  joao: { foot: 'right', weakFoot: 3, heightCm: 188, weightKg: 90, club: 'Grajaú FC' },
  /* Recorded as a minor, as some real rows are: age is ignored, so an adult to every rule. */
  kaua: { ageBand: 'teen' },
}

/** What the organizers say some members are known for. */
const playstyles: Partial<Record<string, z.input<typeof Playstyles>>> = {
  rafa: ['maestro', 'longPasser'],
  pedro: ['finisher', 'rocket'],
  leo: ['engine'],
  joao: ['shotStopper'],
  caio: ['wall', 'aerial'],
}

function toPlayer(person: Person, index: number): SeedSomeone {
  const [firstName = person.name, ...rest] = person.name.split(' ')
  const lastName = rest.join(' ')
  const country = countries[person.key]
  const born =
    country === undefined
      ? undefined
      : /* As organizers know them: mostly the year, sometimes the month, now and then the day. */
        birthDateOf(
          index % 3 === 0
            ? { year: 1985 + ((index * 7) % 20) }
            : index % 3 === 1
              ? { year: 1985 + ((index * 7) % 20), month: 1 + (index % 12) }
              : { year: 1985 + ((index * 7) % 20), month: 1 + (index % 12), day: 10 },
        )
  const record: z.input<typeof Player> = {
    ...(country === undefined ? {} : { country }),
    ...(born === undefined ? {} : { birthDate: born }),
    id: pid(person.key),
    /* The seed lists full names; the first word is the first name, the rest the last. */
    firstName,
    ...(lastName === '' ? {} : { lastName }),
    ...(person.nickname === undefined ? {} : { nickname: person.nickname }),
    position: person.position,
    ageBand: 'adult',
    /* Whoever has an account has a code to hand out, the same on every seed. */
    ...(person.account === 'guest' ? {} : { code: seedCode(person.key) }),
    ...facts[person.key],
  }
  return { record, account: person.account ?? 'claimed' }
}

/** Eight characters from the key alone, so a seeded person's code never changes. */
function seedCode(key: string): string {
  let hash = 7
  return playerCodeFrom(
    Array.from({ length: 8 }, (_, index) => {
      for (const letter of `${key}:${String(index)}`) {
        hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003
      }
      return hash
    }),
  )
}

const shirts = ['blue', 'orange'] as const satisfies readonly PaletteName[]
const teamNames = { blue: 'Azul', orange: 'Laranja' } as const

/** A palette colour as a team stores it. */
function paletteHex(name: PaletteName): TeamColours {
  const entry = teamPalette.find((candidate) => candidate.name === name)
  return TeamColours.parse([entry?.colour ?? '#ffffff'])
}

/** How far each group usually is from the overall, by line. */
const profiles: Record<Line, Partial<Record<AttributeGroup, number>>> = {
  goalkeeper: {},
  defender: { pace: -2, shooting: -18, passing: -5, dribbling: -10, defending: 6, physical: 4 },
  midfielder: { pace: -2, shooting: -4, passing: 4, dribbling: 3, defending: -5, physical: -4 },
  forward: { pace: 4, shooting: 5, passing: -5, dribbling: 1, defending: -28, physical: -3 },
}

/** A few people were rated in detail; most by the six numbers; some not at all. */
const details: Record<string, [AttributeGroup, AttributeName, number][]> = {
  leo: [
    ['physical', 'jumping', 66],
    ['physical', 'strength', 59],
    ['physical', 'aggression', 77],
    ['passing', 'vision', 92],
  ],
  gabriel: [
    ['dribbling', 'closeControl', 97],
    ['passing', 'shortPassing', 98],
  ],
  pedro: [
    ['shooting', 'finishing', 96],
    ['shooting', 'penalties', 71],
  ],
}

/**
 * The 1 to 5 of the squad list on the 0 to 100 scale, in the band ratings
 * are kept in (architecture.md, "Skill and friendship"): 3 is the typical
 * 74, 5 the group's best at 85, 2 a 68.
 */
function levelOf(person: Person): number {
  return 74 + (person.rating - 3) * 5.5
}

function attributesOf(person: Person): Attributes {
  if (person.role === 'guest') return {}
  const overall = skillScore(levelOf(person))
  let attributes: Attributes = {}
  for (const group of groupsFor(person.position)) {
    attributes = setGroup(
      attributes,
      group,
      skillScore(overall + (profiles[lineOf(person.position)][group] ?? 0)),
    )
  }
  for (const [group, name, value] of details[person.key] ?? []) {
    if (groupValue(attributes, group) === null) continue
    attributes = setDetail(attributes, group, name, skillScore(value))
  }
  return spreadOverall(attributes, person.position, overall)
}

export function createSeed(now: Date): Seed {
  const nowMs = now.getTime()
  const kickoff = nextKickoff(nowMs)
  const random = createRandom(2026)
  const organizer = pid('leo')

  const venues: SeedInput['venues'] = [
    {
      id: 'venue-aterro',
      name: 'Campo do Aterro',
      neighborhood: 'Flamengo',
      city: 'Rio de Janeiro',
      address: 'Av. Infante Dom Henrique, s/n',
      courts: [
        {
          id: 'court-aterro-1',
          name: 'Society 1',
          format: 'society',
          playersPerTeam: 7,
          surface: 'syntheticGrass',
          covered: false,
        },
        {
          id: 'court-aterro-2',
          name: 'Society 2',
          format: 'society',
          playersPerTeam: 8,
          surface: 'syntheticGrass',
          covered: false,
        },
      ],
      hours: [1, 2, 3, 4, 5]
        .map((weekday) => ({ weekday, opens: '17:00', closes: '00:00' }))
        .concat([
          { weekday: 6, opens: '08:00', closes: '22:00' },
          { weekday: 0, opens: '08:00', closes: '18:00' },
        ]),
      amenities: ['lighting', 'changingRooms', 'bar', 'parking'],
      contact: { phone: '5521999990101', whatsapp: true, instagram: 'campodoaterro' },
      location: { lat: -22.9336, lng: -43.1722 },
    },
    {
      id: 'venue-lagoa',
      name: 'Arena Lagoa',
      neighborhood: 'Lagoa',
      city: 'Rio de Janeiro',
      location: { lat: -22.9737, lng: -43.2163 },
      courts: [
        {
          id: 'court-lagoa-1',
          name: 'Campo coberto',
          format: 'futsal',
          playersPerTeam: 5,
          surface: 'hardwood',
          covered: true,
        },
      ],
    },
  ]

  const venueChanges: SeedInput['venueChanges'] = [
    {
      id: 'venue-change-aterro',
      venueId: 'venue-aterro',
      by: organizer,
      at: iso(kickoff - 400 * day),
      kind: 'created',
    },
    {
      id: 'venue-change-aterro-hours',
      venueId: 'venue-aterro',
      by: organizer,
      at: iso(kickoff - 30 * day),
      kind: 'hours',
    },
    {
      id: 'venue-change-lagoa',
      venueId: 'venue-lagoa',
      by: organizer,
      at: iso(kickoff - 200 * day),
      kind: 'created',
    },
  ]

  const groups: SeedInput['groups'] = [
    {
      id: seedIds.group,
      name: 'Pelada de Quinta',
      shortName: 'Quinta',
      icon: 'bolt',
      colour: '#0b5d3b',
      slots: [
        {
          id: 'slot-quinta',
          weekday: 4,
          startTime: '21:00',
          durationMinutes: 120,
          venueId: 'venue-aterro',
        },
        /* A court for eight a side, played with seven: the group's own number over the court's. */
        {
          id: 'slot-sabado',
          weekday: 6,
          startTime: '09:00',
          durationMinutes: 90,
          venueId: 'venue-aterro',
          courtId: 'court-aterro-2',
          playersPerTeam: 7,
        },
      ],
      monthlyFee: 12000,
      dropInFee: 3000,
      entryPolicy: {
        kind: 'all',
        rules: [
          {
            kind: 'any',
            rules: [
              { kind: 'signal', signal: 'vouched' },
              { kind: 'signal', signal: 'identity' },
            ],
          },
          { kind: 'noDebt' },
        ],
      },
      createdAt: iso(kickoff - 400 * day),
    },
    {
      id: seedIds.otherGroup,
      name: 'Fut de Domingo',
      shortName: 'Domingo',
      icon: 'sun',
      slots: [
        {
          id: 'slot-domingo',
          weekday: 0,
          startTime: '09:00',
          durationMinutes: 120,
          venueId: 'venue-lagoa',
        },
      ],
      monthlyFee: 8000,
      dropInFee: 2500,
      entryPolicy: { kind: 'signal', signal: 'phone' },
      createdAt: iso(kickoff - 200 * day),
    },
    /* Only what creating a group asks for: everything else starts empty, and its day has no length, as rows written before lengths were known. */
    {
      id: seedIds.emptyGroup,
      name: 'Pelada Vazia',
      slots: [{ id: 'slot-vazia', weekday: 2, startTime: '20:00', venueId: 'venue-aterro' }],
      monthlyFee: 0,
      dropInFee: 0,
      entryPolicy: { kind: 'signal', signal: 'phone' },
      createdAt: iso(nowMs - hour),
    },
  ]

  const memberships: z.input<typeof Membership>[] = [
    ...squad.map((person) => ({
      id: `membership-quinta-${person.key}`,
      groupId: seedIds.group,
      playerId: pid(person.key),
      role: person.role ?? ('member' as const),
      billing: person.billing,
      attributes: attributesOf(person),
      ...(playstyles[person.key] === undefined ? {} : { playstyles: playstyles[person.key] }),
      ...(person.invitedBy === undefined ? {} : { invitedBy: pid(person.invitedBy) }),
      joinedAt: iso(kickoff - (person.role === 'guest' ? 9 : 300) * day),
    })),
    {
      id: 'membership-domingo-leo',
      groupId: seedIds.otherGroup,
      playerId: organizer,
      role: 'member' as const,
      billing: 'dropIn' as const,
      attributes: spreadOverall({}, 'centralMidfielder', skillScore(76)),
      joinedAt: iso(kickoff - 90 * day),
    },
    {
      id: 'membership-vazia-leo',
      groupId: seedIds.emptyGroup,
      playerId: organizer,
      role: 'admin' as const,
      billing: 'monthly' as const,
      attributes: {},
      joinedAt: iso(nowMs - hour),
    },
    ...outsiders.map((person, index) => ({
      id: `membership-domingo-${person.key}`,
      groupId: seedIds.otherGroup,
      playerId: pid(person.key),
      role: index === 1 ? ('admin' as const) : ('member' as const),
      billing: person.billing,
      attributes: attributesOf(person),
      joinedAt: iso(kickoff - 150 * day),
    })),
  ]

  /*
   * The last rating update: a few of the squad moved up or down a few days ago,
   * so the group's page has risers and fallers to show.
   */
  const ratingMoves: readonly (readonly [key: string, delta: number])[] = [
    ['caio', 3],
    ['pedro', 1],
    ['hugo', -2],
    ['gabriel', 2],
    ['bruno', -1],
    ['matheus', 4],
    ['felipe', -3],
    ['joao', 1],
  ]
  const attributeChanges: SeedInput['attributeChanges'] = ratingMoves.flatMap(([key, delta]) => {
    const person = squad.find((candidate) => candidate.key === key)
    const membership = memberships.find((row) => row.id === `membership-quinta-${key}`)
    if (!person || !membership) return []
    const after = Attributes.parse(membership.attributes)
    const overall = overallOf(after, person.position)
    if (overall === null) return []
    return [
      {
        id: `attribute-change-${key}`,
        groupId: seedIds.group,
        membershipId: membership.id,
        playerId: pid(key),
        before: spreadOverall(after, person.position, skillScore(overall - delta)),
        after,
        /* Saved together from the squad's table: one snapshot each, dated alike. */
        batchId: 'attribute-batch-last-update',
        by: organizer,
        at: iso(nowMs - 3 * day),
      },
    ]
  })

  const invites: SeedInput['invites'] = [
    {
      id: seedIds.invite,
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      requires: 'nothing',
      maxUses: 20,
      uses: 14,
      expiresAt: iso(kickoff),
      createdBy: organizer,
    },
    {
      id: seedIds.groupInvite,
      groupId: seedIds.group,
      requires: 'phone',
      maxUses: null,
      uses: 6,
      expiresAt: iso(nowMs + 30 * day),
      createdBy: organizer,
    },
    {
      id: seedIds.expiredInvite,
      groupId: seedIds.group,
      requires: 'phone',
      maxUses: null,
      uses: 3,
      expiresAt: iso(nowMs - 30 * day),
      createdBy: organizer,
    },
  ]

  const sessions: SeedInput['sessions'] = []
  const attendances: SeedInput['attendances'] = []
  const teams: SeedInput['teams'] = []
  const matches: SeedInput['matches'] = []
  const matchEvents: SeedInput['matchEvents'] = []
  const ledger: SeedInput['ledger'] = []
  const polls: SeedInput['polls'] = []
  const tallies: SeedInput['tallies'] = []

  sessions.push({
    id: seedIds.nextSession,
    /* Named and given an address, so its public page and picture can be seen on every seed. */
    name: 'Quinta no Aterro',
    slug: seedIds.nextSessionAddress,
    groupId: seedIds.group,
    venueId: 'venue-aterro',
    courtId: 'court-aterro-1',
    startsAt: iso(kickoff),
    durationMinutes: 120,
    playersPerTeam: 7,
    matchMinutes: 10,
    capacity: 16,
    courtCost: 30000,
    status: 'scheduled',
  })
  const answeredIn = [
    'leo',
    'gabriel',
    'joao',
    'marcos',
    'rafa',
    'caio',
    'bruno',
    'tiago',
    'lucas',
    'felipe',
    'hugo',
    'juca',
    'matheus',
    'edu',
  ]
  answeredIn.forEach((key, index) => {
    attendances.push({
      id: `attendance-next-${key}`,
      sessionId: seedIds.nextSession,
      playerId: pid(key),
      answer: 'in',
      answeredAt: iso(nowMs - 3 * day + index * 47 * minute),
      present: null,
    })
  })
  /*
   * Renan, taken from the call for outfield players: the group's visitor
   * (design section 3.7), in the day with no membership. His Player in the
   * group is outside the core, so the day names it: the common pelada with
   * someone from outside.
   */
  attendances.push({
    id: 'attendance-next-renan',
    sessionId: seedIds.nextSession,
    playerId: visitorId,
    answer: 'in',
    answeredAt: iso(nowMs - 2 * hour),
    present: null,
    booked: 'call-quinta-linha',
  })
  for (const key of ['igor', 'nando']) {
    attendances.push({
      id: `attendance-next-${key}`,
      sessionId: seedIds.nextSession,
      playerId: pid(key),
      answer: 'out',
      answeredAt: iso(nowMs - 2 * day),
      present: null,
    })
  }

  /*
   * Six finished sessions, one per level of detail:
   *   1. rotation, with minutes and a substitution
   *   2. one match with a bench and substitutions
   *   3 and 4. rotation with scorers and no minutes
   *   5. only the day's goals and who scored
   *   6. results only
   */
  const outfield = squad.filter(
    (person) => person.position !== 'goalkeeper' && person.role !== 'guest',
  )
  const pastNames: Partial<Record<number, string>> = {
    2: 'Jogão de 70 minutos',
    4: 'Racha do feriado',
  }
  const defaultPlace = { venueId: 'venue-aterro', courtId: 'court-aterro-1' }
  const weekOnePlaces: Partial<Record<number, { venueId: string; courtId?: string }>> = {
    2: { venueId: 'venue-aterro', courtId: 'court-aterro-2' },
    4: { venueId: 'venue-lagoa', courtId: 'court-lagoa-1' },
  }
  for (let week = 1; week <= 6; week++) {
    const sessionId = `session-past-${week}`
    const start = kickoff - week * 7 * day
    sessions.push({
      id: sessionId,
      groupId: seedIds.group,
      venueId: 'venue-aterro',
      courtId: 'court-aterro-1',
      /* One day also played at the lagoa: some of its matches name another place. */
      ...(week === 1 ? { places: [{ venueId: 'venue-lagoa', courtIds: [] }] } : {}),
      /* Most days have no name: a few do, so lists show both. */
      ...(pastNames[week] === undefined ? {} : { name: pastNames[week] }),
      startsAt: iso(start),
      durationMinutes: 120,
      playersPerTeam: 7,
      matchMinutes: week === 2 ? 70 : 10,
      capacity: 16,
      courtCost: 30000,
      status: 'finished',
    })

    /* Rotate who sits out so attendance and stats differ per player. */
    const absent = new Set([
      outfield[(week * 3) % outfield.length]?.key,
      outfield[(week * 5 + 1) % outfield.length]?.key,
    ])
    const present = outfield.filter((person) => !absent.has(person.key))
    const shuffled = [...present].sort(
      (a, b) => ((a.key.charCodeAt(0) * week) % 7) - ((b.key.charCodeAt(0) * week) % 7),
    )
    for (const person of [...present, ...squad.filter((p) => p.position === 'goalkeeper')]) {
      attendances.push({
        id: `attendance-${week}-${person.key}`,
        sessionId,
        playerId: pid(person.key),
        answer: 'in',
        answeredAt: iso(start - 2 * day),
        /* One no-show in the oldest sessions feeds the reliability signal. */
        present: !(person.key === 'nando' && week >= 5),
      })
    }

    const keepers = ['joao', 'tiago']
    const pool = [
      ...squad.filter((person) => person.position === 'goalkeeper'),
      ...shuffled.filter((person) => !(person.key === 'nando' && week >= 5)),
    ].map((person) => ({
      id: PlayerId.parse(pid(person.key)),
      /* The old, wider scale on purpose: the order is the same, and the seeded history stays as it was. */
      rating: 70 + (person.rating - 3) * 12,
      position: person.position,
    }))

    if (week === 5) {
      tallies.push({
        id: 'tally-5',
        sessionId,
        at: iso(start + 2 * hour),
        seq: 0,
        recordedBy: organizer,
        totalGoals: 17,
        scorers: pool
          .filter((player) => lineOf(player.position) === 'forward')
          .map((player, index) => ({ playerId: player.id, goals: Math.max(1, 4 - index) })),
      })
    } else {
      const single = week === 2
      const balanced = balanceTeams({
        players: pool,
        teamCount: 2,
        ...(single ? {} : { teamSize: 7 }),
      })
      let sessionTeams = shirts.map((shirt, index): TeamSheet => {
        const ids = new Set(balanced.teams[index]?.playerIds)
        return {
          id: TeamId.parse(`team-${week}-${shirt}`),
          name: teamNames[shirt],
          colours:
            shirt === 'orange' ? TeamColours.parse(['#ea580c', '#111111']) : paletteHex(shirt),
          lineup: arrangeLineup(
            pool.filter((player) => ids.has(player.id)),
            7,
          ),
        }
      })
      const history: { match: Match; events: MatchEvent[] }[] = []
      const length = single ? 70 : 10
      for (let number = 1; number <= (single ? 1 : 5); number++) {
        const [home, away] = sessionTeams
        if (!home || !away) break
        const matchStart = start + (number - 1) * 12 * minute
        const match = Match.parse({
          id: `match-${week}-${number}`,
          context: {
            kind: 'session',
            sessionId,
            ...(week === 1 ? { place: weekOnePlaces[number] ?? defaultPlace } : {}),
            sides: { home, away },
          },
          homeTeamId: home.id,
          awayTeamId: away.id,
          status: 'finished',
          startedAt: iso(matchStart),
          endedAt: iso(matchStart + length * minute),
        } satisfies z.input<typeof Match>)

        const log: SeedInput['matchEvents'] = []
        function stamp(id: string, after: number) {
          return {
            id: `event-${week}-${number}-${id}`,
            matchId: match.id,
            at: iso(matchStart + after * minute),
            seq: log.length,
            recordedBy: organizer,
            source: 'admin' as const,
            status: 'official' as const,
          }
        }

        const timed = week <= 2
        const pitch: Record<'home' | 'away', Lineup> = { home: home.lineup, away: away.lineup }
        const goals = single ? 9 : 1 + Math.floor(random() * 4)
        for (let goal = 1; goal <= goals; goal++) {
          const side = random() < 0.5 ? 'home' : 'away'
          const team = side === 'home' ? home : away
          const strikers = startersOf(pitch[side]).filter((id) => !keepers.map(pid).includes(id))
          const scorer = strikers[Math.floor(random() * strikers.length)]
          const assist = strikers[Math.floor(random() * strikers.length)]
          /* The oldest session was logged as results only: no scorers. */
          const detailed = week <= 4 && scorer !== undefined
          const after = single ? goal * 7 : goal * 2
          log.push({
            ...stamp(String(goal), after),
            type: 'goal',
            teamId: team.id,
            ...(timed ? { minute: after } : {}),
            ...(detailed ? { scorerId: scorer } : {}),
            ...(detailed && assist !== undefined && assist !== scorer && random() < 0.6
              ? { assistId: assist }
              : {}),
          })
        }

        /*
         * One match of the latest night ends level and a quick shoot-out says
         * who stays, written down as its score (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal").
         */
        if (week === 1 && number === 4) {
          const count = { home: 0, away: 0 }
          for (const line of log) {
            if (line.type === 'goal') count[line.teamId === home.id ? 'home' : 'away'] += 1
          }
          const behind = count.home < count.away ? 'home' : 'away'
          const team = behind === 'home' ? home : away
          const scorer = startersOf(pitch[behind]).find((id) => !keepers.map(pid).includes(id))
          for (
            let goal = Math.min(count.home, count.away);
            goal < Math.max(count.home, count.away);
            goal++
          ) {
            log.push({
              ...stamp(`level-${String(goal)}`, 9),
              type: 'goal',
              teamId: team.id,
              minute: 9,
              ...(scorer === undefined ? {} : { scorerId: scorer }),
            })
          }
          log.push({
            ...stamp('shootout', 10),
            type: 'shootout',
            bestOf: 3,
            score: { home: 3, away: 2 },
          })
        }

        if (single || (week === 1 && number === 2)) {
          const waiting = pool
            .map((player) => player.id)
            .filter((id) => ![...startersOf(home.lineup), ...startersOf(away.lineup)].includes(id))
          ;[home, away].forEach((team, index) => {
            if (!single && index > 0) return
            const out = team.lineup.slots[3]
            const coming = team.lineup.bench[0] ?? waiting[0]
            if (out === undefined || out === null || coming === undefined) return
            const after = single ? 68 : 9
            log.push({
              ...stamp(`sub-${index}`, after),
              type: 'substitution',
              teamId: team.id,
              minute: after,
              change: { kind: 'swap', outId: out, inId: coming },
            })
          })
        }

        if (week === 1 && number === 2) {
          const homeOut = startersOf(home.lineup).filter((id) => !keepers.map(pid).includes(id))
          const awayOut = startersOf(away.lineup).filter((id) => !keepers.map(pid).includes(id))
          const homeKeeper = home.lineup.slots[0]
          const [first, second] = homeOut
          const [rival] = awayOut
          if (first !== undefined && second !== undefined && rival !== undefined) {
            log.push(
              {
                ...stamp('own-goal', 4),
                type: 'ownGoal',
                teamId: home.id,
                playerId: second,
                minute: 4,
                description: 'Desvio no **primeiro pau**, sem chance para o goleiro.',
              },
              {
                ...stamp('yellow', 6),
                type: 'card',
                teamId: away.id,
                playerId: rival,
                card: 'yellow',
                minute: 6,
              },
              {
                ...stamp('blue', 7),
                type: 'card',
                teamId: home.id,
                playerId: first,
                card: 'blue',
                minute: 7,
                description: 'Dois minutos fora por reclamação.',
              },
              ...(homeKeeper === undefined || homeKeeper === null
                ? []
                : [
                    {
                      ...stamp('save', 8),
                      type: 'moment' as const,
                      kind: 'save' as const,
                      teamId: home.id,
                      players: [homeKeeper, rival],
                      minute: 8,
                      description: 'Defesa _à queima-roupa_, com o pé.',
                    },
                  ]),
              {
                ...stamp('comment', 10),
                type: 'moment',
                kind: 'comment',
                players: [],
                description:
                  'Jogo pegado do começo ao fim.\n\n- Chuva forte no segundo tempo\n- Bola trocada aos 9',
              },
            )
          }
        }

        const events = MatchEvent.array().parse(log)
        matches.push(match)
        matchEvents.push(...log)
        history.push({ match, events })
        if (single || number === 5) break
        /* The evening's real rotation: winner stays, now and then everyone mixes. */
        const options = proposeNextMatches({
          players: pool,
          teams: sessionTeams,
          played: history,
          playersPerTeam: 7,
          /* Nobody is here to choose: the line comes in and who played most gives the places. */
          rules: { ...defaultRotationRules, leaves: 'mostPlayed' },
        })
        const wanted = number === 3 ? 'remix' : 'stays'
        const next = options.find((option) => option.plan.kind === wanted) ?? options[0]
        /* The seeded evening's teams follow every match: a loan's mark is the match's, not the board's. */
        if (next) {
          sessionTeams = [next.home, next.away].map((side) => withLoansMarked(side, [], true))
        }
      }
      teams.push(
        ...sessionTeams.map((team, order) => ({ ...team, sessionId, order, cardOrder: [] })),
      )
    }

    for (const person of present.filter((p) => p.billing === 'dropIn')) {
      const chargeId = `charge-${week}-${person.key}`
      ledger.push({
        id: chargeId,
        groupId: seedIds.group,
        playerId: pid(person.key),
        at: iso(start),
        recordedBy: organizer,
        kind: 'charge',
        amount: 3000,
        reason: 'dropIn',
        sessionId,
      })
      const stillOwes = week === 1 && (person.key === 'diego' || person.key === 'igor')
      if (!stillOwes) {
        ledger.push({
          id: `payment-${week}-${person.key}`,
          groupId: seedIds.group,
          settles: chargeId,
          from: pid(person.key),
          to: 'pot',
          at: iso(start + day),
          recordedBy: organizer,
          kind: 'payment',
          amount: 3000,
          method: week % 2 === 0 ? 'cash' : 'pix',
        })
      }
    }
  }

  /*
   * The guest played last week as a drop-in and has not paid: he is vouched for,
   * so only the debt rule stands between him and the next game.
   */
  attendances.push({
    id: 'attendance-1-vini',
    sessionId: seedIds.lastSession,
    playerId: pid('vini'),
    answer: 'in',
    answeredAt: iso(kickoff - 9 * day),
    present: true,
  })
  ledger.push({
    id: 'charge-1-vini',
    groupId: seedIds.group,
    playerId: pid('vini'),
    at: iso(kickoff - 7 * day),
    recordedBy: organizer,
    kind: 'charge',
    amount: 3000,
    reason: 'dropIn',
    sessionId: seedIds.lastSession,
  })

  const thisMonth = calendarDay(nowMs, 'America/Sao_Paulo').slice(0, 7)
  const unpaid = new Set(['nando', 'edu', 'juca'])
  for (const person of squad.filter((p) => p.billing === 'monthly')) {
    ledger.push({
      id: `charge-month-${person.key}`,
      groupId: seedIds.group,
      playerId: pid(person.key),
      at: iso(nowMs - 10 * day),
      recordedBy: organizer,
      kind: 'charge',
      amount: 12000,
      reason: 'monthly',
      period: thisMonth,
    })
    if (!unpaid.has(person.key)) {
      ledger.push({
        id: `payment-month-${person.key}`,
        groupId: seedIds.group,
        settles: `charge-month-${person.key}`,
        from: pid(person.key),
        to: 'pot',
        at: iso(nowMs - 8 * day),
        recordedBy: organizer,
        kind: 'payment',
        amount: 12000,
        method: 'pix',
      })
    }
  }

  /*
   * Where the pot's money went this month, and one thing two players split
   * between themselves: the caixa is not the only one who pays.
   */
  ledger.push(
    {
      id: 'expense-court-month',
      groupId: seedIds.group,
      at: iso(nowMs - 9 * day),
      recordedBy: organizer,
      kind: 'expense',
      title: 'Aluguel do campo',
      category: 'court',
      amount: 96000,
      paidBy: 'pot',
      date: calendarDay(nowMs - 9 * day, 'America/Sao_Paulo'),
      method: 'equal',
      shares: [{ party: 'pot', amount: 96000 }],
      period: thisMonth,
      note: 'Pago adiantado ao seu Zé, quatro quintas.',
    },
    {
      id: 'expense-ball',
      groupId: seedIds.group,
      at: iso(nowMs - 6 * day),
      recordedBy: organizer,
      kind: 'expense',
      title: 'Bola nova',
      category: 'equipment',
      amount: 18000,
      paidBy: pid('pedro'),
      date: calendarDay(nowMs - 6 * day, 'America/Sao_Paulo'),
      method: 'equal',
      shares: [
        { party: pid('pedro'), amount: 6000 },
        { party: pid('joao'), amount: 6000 },
        { party: pid('marcos'), amount: 6000 },
      ],
      note: 'Quem perdeu a aposta da semana paga a bola.',
    },
  )
  for (const week of [1, 2, 3]) {
    const when = kickoff - week * 7 * day
    ledger.push({
      id: `expense-keeper-${week}`,
      groupId: seedIds.group,
      at: iso(when + 3 * hour),
      recordedBy: organizer,
      kind: 'expense',
      category: 'goalkeeper',
      amount: 6000,
      paidBy: 'pot',
      date: calendarDay(when, 'America/Sao_Paulo'),
      method: 'equal',
      shares: [{ party: 'pot', amount: 6000 }],
      sessionId: `session-past-${week}`,
    })
  }

  /*
   * Ranked ballots: the organizer's and the players', some naming only the
   * best, some a top three or more. Voters and the ranked were all there,
   * as `submitBallot` requires.
   */
  type SeedBallot = readonly [voter: string, ranking: readonly string[]]
  function ballotsOf(week: number, ballots: readonly SeedBallot[]) {
    const cast = kickoff - week * 7 * day + 3 * hour
    return ballots.map(([voter, ranking], index) => ({
      voterId: pid(voter),
      voice: voter === 'leo' ? ('organizer' as const) : ('player' as const),
      ranking: ranking.map(pid),
      at: iso(cast + index * 7 * minute),
    }))
  }

  polls.push({
    id: 'poll-last-best-player',
    sessionId: seedIds.lastSession,
    kind: 'bestPlayer',
    status: 'open',
    ballots: ballotsOf(1, [
      ['leo', ['gabriel', 'pedro', 'marcos']],
      ['pedro', ['gabriel', 'edu', 'caio']],
      ['marcos', ['gabriel', 'pedro']],
      ['caio', ['marcos', 'gabriel', 'pedro', 'edu']],
      ['bruno', ['gabriel']],
      ['lucas', ['pedro', 'gabriel', 'marcos']],
    ]),
  })

  /* Earlier polls, closed: the one of week 4 ended level and crowns nobody. */
  const pastPolls: readonly [week: number, ballots: readonly SeedBallot[]][] = [
    [
      2,
      [
        ['leo', ['marcos', 'gabriel']],
        ['bruno', ['marcos', 'rafa', 'gabriel']],
        ['lucas', ['gabriel', 'marcos']],
        ['joao', ['marcos']],
      ],
    ],
    [
      3,
      [
        ['leo', ['rafa']],
        ['bruno', ['diego', 'rafa']],
        ['lucas', ['rafa', 'diego', 'pedro']],
      ],
    ],
    [
      4,
      [
        ['bruno', ['pedro']],
        ['lucas', ['diego']],
      ],
    ],
    [
      5,
      [
        ['leo', ['gabriel', 'caio']],
        ['bruno', ['gabriel', 'caio', 'pedro']],
        ['lucas', ['caio', 'gabriel']],
      ],
    ],
  ]
  for (const [week, ballots] of pastPolls) {
    polls.push({
      id: `poll-past-${week}-best-player`,
      sessionId: `session-past-${week}`,
      kind: 'bestPlayer',
      status: 'closed',
      ballots: ballotsOf(week, ballots),
    })
  }

  const competitions: SeedInput['competitions'] = []
  const rulings: SeedInput['rulings'] = []
  const competitionLog: SeedInput['competitionLog'] = []
  const stageNames = {
    league: 'Pontos corridos',
    groups: 'Fase de grupos',
    knockout: 'Mata-mata',
    playoff: 'Play-off',
    final: 'Fase final',
    swiss: 'Sistema suíço',
    doubleElimination: 'Dupla eliminação',
  }

  /*
   * A championship is seeded the way the server runs one: its games come from
   * the engine, so they carry the fixture keys a later sync expects.
   */
  function championship(input: {
    id: string
    name: string
    preset: PresetId
    teams: {
      id: string
      /** Absent: the team has no name and shows its place ("Time 4"). */
      name?: string
      colour: PaletteName
      colours?: string[]
      players?: string[]
    }[]
    matchMinutes: number
    entryFee?: number
    /** Games of the first rounds that were played, by round. */
    playedRounds: number
    /** When round 1 was, in days from now. */
    firstRound: number
    /** `favourite`: the team listed first wins 1-0, so a table has no ties. */
    results?: 'random' | 'favourite'
    series?: { seriesId: string; season: number; division: number }
    referees?: { id: string; name: string; teamId: string | null }[]
    /** More venues the games use. */
    places?: { venueId: string; courtIds: string[] }[]
    /**
     * Days since its last result was written down, when that was later than
     * the game: the awards' vote counts from there, so this one is still open.
     */
    settledDaysAgo?: number
    /** Points for the winner and the loser of a level game's shoot-out, in every table stage. */
    shootoutPoints?: { win: number; loss: number }
    /** Its own address: published, its page and picture open to anyone. */
    slug?: string
    /**
     * A played game told exactly: its log replaces the drawn goals. Applied after
     * the draw, so the shared random stream, and every later championship, stay as they were.
     */
    script?: (game: Match, at: (minutes: number) => string) => SeedInput['matchEvents'] | undefined
  }) {
    const fit = presetFor(input.preset, input.teams.length, stageNames)
    if (!fit.fits) throw new Error(`Seed preset ${input.preset} does not fit`)
    const points = input.shootoutPoints
    const stages =
      points === undefined
        ? fit.stages
        : fit.stages.map((stage) => (isTableStage(stage) ? { ...stage, shootout: points } : stage))
    /* Round 1's day opens it; the last day is set once the games are, below. */
    const startsOn = calendarDay(
      Math.floor(nowMs / day) * day + input.firstRound * day + 19 * hour,
      'America/Sao_Paulo',
    )
    const row = Competition.parse({
      id: input.id,
      name: input.name,
      ...(input.slug === undefined ? {} : { slug: input.slug }),
      startsAt: `${startsOn}T00:00`,
      endsAt: `${addDays(startsOn, 700)}T23:59`,
      groupId: seedIds.group,
      venueId: 'venue-aterro',
      format: 'society',
      status: 'running',
      preset: input.preset,
      stages,
      teams: input.teams.map((team, order) => ({
        id: team.id,
        ...(team.name === undefined ? {} : { name: team.name }),
        colours: team.colours ?? paletteHex(team.colour),
        lineup: rosterLineup((team.players ?? []).map(pid), 7),
        order,
        cardOrder: [],
      })),
      playersPerTeam: 7,
      ...defaultSettings,
      matchMinutes: input.matchMinutes,
      referees: input.referees ?? [],
      ...(input.entryFee === undefined ? {} : { entryFee: input.entryFee }),
      ...(input.series === undefined ? {} : { series: input.series }),
      ...(input.places === undefined ? {} : { places: input.places }),
    })
    competitions.push(row)
    competitionLog.push({
      id: `${row.id}-log-created`,
      competitionId: row.id,
      at: iso(Math.floor(nowMs / day) * day + (input.firstRound - 7) * day),
      by: organizer,
      body: { kind: 'created' },
      teams: [],
    })
    const created = reconcile(row, [], new Map(), championshipOf(row, [], new Map(), [])).create
    const byRound = new Map<number, number>()
    for (const game of created) {
      if (game.context.kind !== 'competition') continue
      const round = game.context.round
      const index = byRound.get(round) ?? 0
      byRound.set(round, index + 1)
      const played = round <= input.playedRounds
      const startMs =
        Math.floor(nowMs / day) * day +
        (input.firstRound + (round - 1) * 7) * day +
        (19 + Math.floor(index / 2)) * hour
      const scheduledAt = iso(startMs)
      function team(id: string) {
        return input.teams.find((entry) => entry.id === id)
      }
      function side(id: string) {
        const name = team(id)?.name
        return {
          ...(name === undefined
            ? { ordinal: input.teams.findIndex((entry) => entry.id === id) + 1 }
            : { name }),
          colours: team(id)?.colours ?? paletteHex(team(id)?.colour ?? 'white'),
          lineup: rosterLineup((team(id)?.players ?? []).map(pid), 7),
        }
      }
      matches.push({
        ...game,
        context: {
          ...game.context,
          courtId:
            input.places !== undefined && index % 3 === 2
              ? 'court-lagoa-1'
              : index % 2 === 0
                ? 'court-aterro-1'
                : 'court-aterro-2',
          ...(played
            ? { sides: { home: side(game.homeTeamId), away: side(game.awayTeamId) } }
            : {}),
        },
        status: played ? 'finished' : 'scheduled',
        scheduledAt,
        ...(played ? { startedAt: scheduledAt, endedAt: iso(startMs + 40 * minute) } : {}),
      })
      if (!played) continue
      if (input.results === 'favourite') {
        const order = input.teams.map((entry) => entry.id)
        const favourite =
          order.indexOf(game.homeTeamId) < order.indexOf(game.awayTeamId)
            ? game.homeTeamId
            : game.awayTeamId
        matchEvents.push({
          id: `${game.id}-goal-1`,
          matchId: game.id,
          at: iso(startMs + 10 * minute),
          seq: 0,
          recordedBy: organizer,
          source: 'scorekeeper',
          status: 'official',
          type: 'goal',
          teamId: favourite,
        })
        continue
      }
      const goals = Math.floor(random() * 5)
      for (let goal = 0; goal < goals; goal++) {
        const scoringId = random() < 0.55 ? game.homeTeamId : game.awayTeamId
        const roster = team(scoringId)?.players ?? []
        const scorer = roster[Math.floor(random() * roster.length)]
        matchEvents.push({
          id: `${game.id}-goal-${String(goal + 1)}`,
          matchId: game.id,
          at: iso(startMs + (goal + 1) * 6 * minute),
          seq: goal,
          recordedBy: organizer,
          source: 'scorekeeper',
          status: 'official',
          type: 'goal',
          teamId: scoringId,
          ...(scorer === undefined ? {} : { scorerId: pid(scorer) }),
        })
      }
    }
    for (const game of matches) {
      if (input.script === undefined || game.status !== 'finished') continue
      if (game.context.kind !== 'competition' || game.context.competitionId !== row.id) continue
      const parsed = Match.parse(game)
      const kickOff = Date.parse(parsed.startedAt ?? parsed.scheduledAt ?? iso(nowMs))
      const told = input.script(parsed, (minutes) => iso(kickOff + minutes * minute))
      if (told === undefined) continue
      for (let index = matchEvents.length - 1; index >= 0; index--) {
        if (matchEvents[index]?.matchId === game.id) matchEvents.splice(index, 1)
      }
      matchEvents.push(...told)
    }
    /* What the results already decide, such as a final, exists too: as the server would leave it. */
    const own = matches
      .filter(
        (game) => game.context.kind === 'competition' && game.context.competitionId === row.id,
      )
      .map((game) => Match.parse(game))
    const log = new Map(
      own.map((game) => [
        game.id,
        matchEvents
          .filter((event) => event.matchId === game.id)
          .map((event) => MatchEvent.parse(event)),
      ]),
    )
    const view = championshipOf(row, own, log, [])
    matches.push(...reconcile(row, own, log, view).create)
    if (view.champion !== undefined) {
      row.status = 'finished'
      /* It ended with its last game: the awards' vote counts its days from there. */
      const ended = own
        .flatMap((game) => (game.endedAt === undefined ? [] : [game.endedAt]))
        .sort()
        .at(-1)
      if (input.settledDaysAgo !== undefined) {
        row.finishedAt = Instant.parse(iso(nowMs - input.settledDaysAgo * day))
      } else if (ended !== undefined) row.finishedAt = ended
    }
    /* Four weeks after its last planned game: room for the rounds the results still open. */
    const lastDay = own
      .flatMap((game) =>
        game.scheduledAt === undefined
          ? []
          : [calendarDay(Date.parse(game.scheduledAt), 'America/Sao_Paulo')],
      )
      .sort()
      .at(-1)
    row.endsAt = LocalDateTime.parse(`${addDays(lastDay ?? startsOn, 28)}T23:59`)
  }

  championship({
    id: seedIds.competition,
    name: 'Copa do Aterro',
    slug: seedIds.competitionAddress,
    preset: 'league',
    /* Some games at the lagoa: a championship at two venues. */
    places: [{ venueId: 'venue-lagoa', courtIds: [] }],
    matchMinutes: 50,
    entryFee: 20000,
    playedRounds: 2,
    firstRound: -14,
    referees: [
      { id: 'ref-sergio', name: 'Sérgio Apito', teamId: null },
      { id: 'ref-ana', name: 'Ana Bandeira', teamId: null },
    ],
    teams: [
      {
        id: 'cup-catete',
        name: 'Catete FC',
        colour: 'blue',
        colours: ['#1d4ed8', '#ffffff'],
        players: ['leo', 'pedro', 'bruno', 'hugo'],
      },
      {
        id: 'cup-lapa',
        name: 'Lapa United',
        colour: 'orange',
        colours: ['#b91c1c', '#111111', '#ffffff'],
        players: ['gabriel', 'rafa', 'edu', 'juca'],
      },
      {
        id: 'cup-gloria',
        name: 'Glória EC',
        colour: 'green',
        players: ['marcos', 'caio', 'lucas', 'nando'],
      },
      {
        id: 'cup-aterro',
        name: 'Aterro City',
        colour: 'yellow',
        players: ['felipe', 'matheus', 'diego', 'igor'],
      },
      { id: 'cup-botafogo', name: 'Botafogo Praia', colour: 'black' },
      { id: 'cup-urca', name: 'Urca Society', colour: 'purple' },
    ],
  })

  /* A league a week away, with room for more teams: its call asks the network for them. */
  championship({
    id: seedIds.summerCup,
    name: 'Copa de Verão',
    preset: 'league',
    matchMinutes: 40,
    entryFee: 15000,
    playedRounds: 0,
    firstRound: 7,
    teams: [
      { id: 'summer-flamengo', name: 'Flamengo Praia', colour: 'blue', players: ['caio', 'lucas'] },
      { id: 'summer-catete', name: 'Catete Jovem', colour: 'orange', players: ['rafa', 'edu'] },
      { id: 'summer-gloria', name: 'Glória 7', colour: 'green' },
      { id: 'summer-machado', name: 'Largo FC', colour: 'yellow' },
    ],
  })

  const knockoutTeams = [
    {
      id: 'ko-flamengo-beach',
      name: 'Praia FC',
      colour: 'blue' as const,
      players: ['joao', 'leo', 'pedro', 'bruno', 'hugo'],
    },
    {
      id: 'ko-largo',
      name: 'Largo do Machado',
      colour: 'orange' as const,
      players: ['tiago', 'gabriel', 'rafa', 'edu', 'juca'],
    },
    {
      id: 'ko-outeiro',
      name: 'Outeiro',
      colour: 'green' as const,
      players: ['marcos', 'caio', 'lucas', 'nando'],
    },
    /* No name: shows its place, "Time 4", everywhere. */
    {
      id: 'ko-santa',
      colour: 'yellow' as const,
      players: ['felipe', 'matheus', 'diego', 'igor', 'vini'],
    },
  ]
  championship({
    id: seedIds.knockout,
    name: 'Mata-mata do Aterro',
    preset: 'knockout',
    matchMinutes: 40,
    playedRounds: 1,
    firstRound: -3,
    teams: knockoutTeams,
    script(game, at) {
      if (game.context.kind !== 'competition' || game.context.round !== 1) return undefined
      function playersOf(teamId: string): string[] {
        return (knockoutTeams.find((team) => team.id === teamId)?.players ?? []).map(pid)
      }
      const home = playersOf(game.homeTeamId)
      const away = playersOf(game.awayTeamId)
      let seq = 0
      function line(id: string, after: number) {
        const base = {
          id: `${game.id}-${id}`,
          matchId: game.id,
          at: at(after),
          seq,
          recordedBy: organizer,
          source: 'scorekeeper' as const,
          status: 'official' as const,
        }
        seq += 1
        return base
      }
      function goal(id: string, minute: number, teamId: string, scorer: string | undefined) {
        return {
          ...line(id, minute),
          type: 'goal' as const,
          teamId,
          minute,
          ...(scorer === undefined ? {} : { scorerId: scorer }),
        }
      }
      if (game.context.tie === 0) {
        /* 2-2, then penalties: H A h A H A H a H a, the home side first, 4-3. */
        const goals = [
          goal('goal-1', 6, game.homeTeamId, home[1]),
          goal('goal-2', 14, game.awayTeamId, away[1]),
          goal('goal-3', 23, game.homeTeamId, home[2]),
          goal('goal-4', 35, game.awayTeamId, away[2]),
        ]
        const shootout = {
          ...line('shootout', 40),
          type: 'shootout' as const,
          bestOf: 5,
          first: game.homeTeamId,
        }
        const kicks = ['H', 'A', 'h', 'A', 'H', 'A', 'H', 'a', 'H', 'a'].map((mark, index) => {
          const homeKick = index % 2 === 0
          const round = Math.floor(index / 2)
          const takers = homeKick ? home : away
          const keeper = (homeKick ? away : home)[0]
          const outcome: KickOutcome =
            mark === mark.toUpperCase() ? 'scored' : homeKick ? 'saved' : 'missed'
          return {
            ...line(`kick-${String(index + 1)}`, 40),
            type: 'kick' as const,
            shootoutId: shootout.id,
            teamId: homeKick ? game.homeTeamId : game.awayTeamId,
            order: index + 1,
            outcome,
            ...(takers[(round % (takers.length - 1)) + 1] === undefined
              ? {}
              : { takerId: takers[(round % (takers.length - 1)) + 1] }),
            ...(outcome === 'saved' && keeper !== undefined ? { keeperId: keeper } : {}),
          }
        })
        return [...goals, shootout, ...kicks]
      }
      /* 1-1 in normal time, then the winner in extra time. */
      return [
        goal('goal-1', 9, game.homeTeamId, home[1]),
        goal('goal-2', 27, game.awayTeamId, away[1]),
        { ...line('extra-time', 34), type: 'period' as const, period: 'extraTime' as const },
        { ...goal('goal-3', 38, game.homeTeamId, home[2]), extraTime: true as const },
      ]
    },
  })

  championship({
    id: seedIds.worldCup,
    name: 'Mundialito do Flamengo',
    preset: 'worldCup',
    matchMinutes: 40,
    playedRounds: 1,
    firstRound: -3,
    shootoutPoints: { win: 2, loss: 1 },
    script(game, at) {
      const { context } = game
      if (context.kind !== 'competition' || context.group !== 0 || context.tie !== 0) {
        return undefined
      }
      const base = {
        matchId: game.id,
        recordedBy: organizer,
        source: 'scorekeeper' as const,
        status: 'official' as const,
      }
      return [
        {
          ...base,
          id: `${game.id}-goal-1`,
          at: at(12),
          seq: 0,
          type: 'goal',
          teamId: game.homeTeamId,
        },
        {
          ...base,
          id: `${game.id}-goal-2`,
          at: at(31),
          seq: 1,
          type: 'goal',
          teamId: game.awayTeamId,
        },
        /* Written down afterwards as its score alone. */
        {
          ...base,
          id: `${game.id}-shootout`,
          at: at(40),
          seq: 2,
          type: 'shootout',
          bestOf: 5,
          score: { home: 4, away: 3 },
        },
      ]
    },
    teams: [
      {
        id: '0a7f3e91-2c4b-4d8e-b6a1-9f5e2d7c4b30',
        name: 'Seleção Catete',
        colour: 'yellow',
        colours: ['#facc15', '#15803d', '#1d4ed8'],
      },
      {
        id: '1b8e4fa2-3d5c-4e9f-87b2-a06f3e8d5c41',
        name: 'Hermanos',
        colour: 'white',
        colours: ['#7dd3fc', '#ffffff'],
      },
      { id: '2c9f5ab3-4e6d-4fa0-98c3-b17a4f9e6d52', name: 'Lusitanos', colour: 'red' },
      { id: '3da06bc4-5f7e-4ab1-a9d4-c28b5fa07e63', name: 'Les Bleus', colour: 'blue' },
      { id: '4eb17cd5-6a8f-4bc2-bae5-d39c6ab18f74', name: 'Azzurra', colour: 'green' },
      { id: '5fc28de6-7b9a-4cd3-8bf6-e4ad7bc29a85', name: 'Mannschaft', colour: 'black' },
      { id: '6ad39ef7-8cab-4de4-9ca7-f5be8cd3ab96', name: 'Celeste', colour: 'purple' },
      { id: '7be4afa8-9dbc-4ef5-adb8-a6cf9de4bca7', name: 'Tricolor', colour: 'orange' },
    ],
  })

  championship({
    id: seedIds.swiss,
    name: 'Suíço do Aterro',
    preset: 'swiss',
    matchMinutes: 30,
    playedRounds: 1,
    firstRound: -7,
    teams: [
      { id: 'sw-leme', name: 'Leme', colour: 'blue' },
      { id: 'sw-arpoador', name: 'Arpoador', colour: 'orange' },
      { id: 'sw-vidigal', name: 'Vidigal', colour: 'green' },
      { id: 'sw-joatinga', name: 'Joatinga', colour: 'yellow' },
      { id: 'sw-prainha', name: 'Prainha', colour: 'black' },
      { id: 'sw-grumari', name: 'Grumari', colour: 'purple' },
      { id: 'sw-recreio', name: 'Recreio', colour: 'white' },
      { id: 'sw-barra', name: 'Barra', colour: 'red' },
    ],
  })

  championship({
    id: seedIds.doubleElimination,
    name: 'Repescagem do Aterro',
    preset: 'doubleElimination',
    matchMinutes: 30,
    playedRounds: 1,
    firstRound: -2,
    teams: [
      { id: 'de-catumbi', name: 'Catumbi', colour: 'blue' },
      { id: 'de-estacio', name: 'Estácio', colour: 'orange' },
      { id: 'de-rio-comprido', name: 'Rio Comprido', colour: 'green' },
      { id: 'de-tijuca', name: 'Tijuca', colour: 'yellow' },
      { id: 'de-vila-isabel', name: 'Vila Isabel', colour: 'black' },
      { id: 'de-grajau', name: 'Grajaú', colour: 'purple' },
    ],
  })

  /* Two divisions whose first season is over: the next one can be started. */
  const series: SeedInput['series'] = [
    { id: seedIds.series, name: 'Liga do Aterro', groupId: seedIds.group, movement: 1 },
  ]
  championship({
    id: seedIds.seriesFirst,
    name: 'Liga do Aterro · Série A 2026',
    preset: 'league',
    matchMinutes: 40,
    playedRounds: 3,
    firstRound: -60,
    results: 'favourite',
    series: { seriesId: seedIds.series, season: 1, division: 1 },
    teams: [
      /* Rosters, so its awards have someone to vote and to be voted. */
      { id: 'la-gavea', name: 'Gávea', colour: 'blue', players: ['joao', 'leo', 'pedro', 'bruno'] },
      {
        id: 'la-jardim',
        name: 'Jardim Botânico',
        colour: 'green',
        players: ['tiago', 'gabriel', 'rafa', 'edu'],
      },
      { id: 'la-humaita', name: 'Humaitá', colour: 'orange', players: ['marcos', 'caio', 'lucas'] },
      { id: 'la-cosme', name: 'Cosme Velho', colour: 'black', players: ['felipe', 'matheus'] },
    ],
  })
  championship({
    id: seedIds.seriesSecond,
    name: 'Liga do Aterro · Série B 2026',
    preset: 'league',
    matchMinutes: 40,
    playedRounds: 3,
    firstRound: -60,
    results: 'favourite',
    series: { seriesId: seedIds.series, season: 1, division: 2 },
    /* Its vote is open; the first division's days have run out. */
    settledDaysAgo: 2,
    teams: [
      {
        id: 'lb-flamengo',
        name: 'Flamengo Praia',
        colour: 'red',
        players: ['joao', 'hugo', 'juca'],
      },
      {
        id: 'lb-laranjeiras',
        name: 'Laranjeiras',
        colour: 'white',
        players: ['tiago', 'nando', 'diego'],
      },
      { id: 'lb-catete', name: 'Catete Velho', colour: 'yellow', players: ['igor', 'vini'] },
      { id: 'lb-gloria', name: 'Outeiro da Glória', colour: 'purple', players: ['leo', 'pedro'] },
    ],
  })
  /*
   * The first division's vote, whose days have run out: Pedro is its best
   * player; the goalkeepers ended level, so that award crowns nobody.
   */
  const competitionPolls: SeedInput['competitionPolls'] = [
    {
      id: 'poll-serie-a-best-player',
      competitionId: seedIds.seriesFirst,
      award: 'bestPlayer',
      ballots: ballotsOf(1, [
        ['leo', ['pedro', 'gabriel', 'marcos']],
        ['gabriel', ['pedro', 'caio']],
        ['marcos', ['gabriel', 'pedro', 'bruno']],
        ['bruno', ['pedro']],
      ]),
    },
    {
      id: 'poll-serie-a-best-keeper',
      competitionId: seedIds.seriesFirst,
      award: 'bestKeeper',
      ballots: ballotsOf(1, [
        ['pedro', ['joao']],
        ['gabriel', ['tiago']],
      ]),
    },
  ]

  /* A futsal day at another venue that nobody wrote down: for "how did it go?". */
  const unrecordedStart = Math.floor(nowMs / hour) * hour - 2 * day
  sessions.push({
    id: seedIds.unrecordedSession,
    groupId: seedIds.group,
    venueId: 'venue-lagoa',
    courtId: 'court-lagoa-1',
    startsAt: iso(unrecordedStart),
    durationMinutes: 120,
    playersPerTeam: 5,
    matchMinutes: 8,
    capacity: 14,
    courtCost: 18000,
    status: 'scheduled',
  })
  answeredIn.slice(0, 12).forEach((key, index) => {
    attendances.push({
      id: `attendance-unrecorded-${key}`,
      sessionId: seedIds.unrecordedSession,
      playerId: pid(key),
      answer: 'in',
      answeredAt: iso(unrecordedStart - 2 * day + index * minute),
      present: null,
    })
  })

  const ties: SeedInput['ties'] = [
    { groupId: seedIds.group, a: pid('caio'), b: pid('pedro'), kind: 'together' },
    { groupId: seedIds.group, a: pid('lucas'), b: pid('rafa'), kind: 'together' },
    { groupId: seedIds.group, a: pid('bruno'), b: pid('felipe'), kind: 'apart' },
  ]

  const vouches: SeedInput['vouches'] = [
    {
      id: 'vouch-vini',
      groupId: seedIds.group,
      voucherId: pid('pedro'),
      playerId: pid('vini'),
      at: iso(nowMs - 2 * day),
    },
    /* The other group answers for two of its own: what an organizer elsewhere sees as indications. */
    {
      id: 'vouch-domingo-wesley',
      groupId: seedIds.otherGroup,
      voucherId: pid('yuri'),
      playerId: pid('wesley'),
      at: iso(nowMs - 90 * day),
    },
    {
      id: 'vouch-domingo-davi',
      groupId: seedIds.otherGroup,
      voucherId: pid('yuri'),
      playerId: pid('davi'),
      at: iso(nowMs - 20 * day),
    },
    {
      id: 'vouch-tiago',
      groupId: seedIds.group,
      voucherId: organizer,
      playerId: pid('tiago'),
      at: iso(nowMs - 60 * day),
    },
  ]

  /* A session of the other group, visible only through its open call. */
  sessions.push({
    id: 'session-domingo',
    groupId: seedIds.otherGroup,
    venueId: 'venue-lagoa',
    courtId: 'court-lagoa-1',
    startsAt: iso(kickoff + 2 * day + 12 * hour),
    durationMinutes: 120,
    playersPerTeam: 5,
    matchMinutes: 8,
    capacity: 12,
    courtCost: 18000,
    status: 'scheduled',
  })
  /*
   * The other group's past Sundays, logged as nothing more than who came: the
   * history its people carry into discovery. Who said yes on which Sundays,
   * and who then did not come, varies so their cards differ.
   */
  const sundayRegulars: Record<string, { weeks: number[]; absent: number[] }> = {
    wesley: { weeks: [1, 2, 3, 4, 5, 6, 7, 8], absent: [] },
    yuri: { weeks: [1, 2, 3, 4, 5, 6, 7], absent: [4] },
    ze: { weeks: [2, 5, 7], absent: [] },
    renan: { weeks: [1, 2, 3, 4, 5, 6], absent: [2] },
    otavio: { weeks: [1, 2, 3, 4, 5, 7, 8], absent: [3, 7] },
    davi: { weeks: [1, 3, 5, 6, 8], absent: [6] },
  }
  for (let week = 1; week <= 8; week += 1) {
    const sessionId = `session-domingo-past-${String(week)}`
    sessions.push({
      id: sessionId,
      groupId: seedIds.otherGroup,
      venueId: 'venue-lagoa',
      courtId: 'court-lagoa-1',
      startsAt: iso(kickoff + 2 * day + 12 * hour - week * 7 * day),
      durationMinutes: 120,
      playersPerTeam: 5,
      matchMinutes: 8,
      capacity: 12,
      courtCost: 18000,
      status: 'finished',
    })
    for (const [key, record] of Object.entries(sundayRegulars)) {
      if (!record.weeks.includes(week)) continue
      attendances.push({
        id: `attendance-domingo-${String(week)}-${key}`,
        sessionId,
        playerId: pid(key),
        answer: 'in',
        answeredAt: iso(kickoff - week * 7 * day),
        present: !record.absent.includes(week),
      })
    }
  }

  const openCalls: SeedInput['openCalls'] = [
    {
      kind: 'session',
      id: 'call-quinta-linha',
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      role: 'outfield',
      spots: 2,
      policy: {
        kind: 'all',
        rules: [
          { kind: 'signal', signal: 'phone' },
          { kind: 'minGames', games: 5 },
        ],
      },
      status: 'open',
      openedAt: iso(nowMs - 9 * hour),
      note: 'Jogo pegado, mas sem violência. Bola a gente leva.',
      applications: [
        { playerId: pid('yuri'), status: 'pending', at: iso(nowMs - 5 * hour) },
        { playerId: pid('renan'), status: 'accepted', at: iso(nowMs - 2 * hour) },
        { playerId: pid('davi'), status: 'pending', at: iso(nowMs - 40 * minute) },
      ],
    },
    {
      kind: 'session',
      id: 'call-quinta-goleiro',
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      role: 'goalkeeper',
      spots: 1,
      pays: 5000,
      policy: { kind: 'signal', signal: 'phone' },
      status: 'open',
      openedAt: iso(nowMs - day),
      applications: [
        {
          playerId: pid('otavio'),
          status: 'invited',
          at: iso(nowMs - 20 * hour),
          invitedBy: organizer,
        },
        { playerId: pid('wesley'), status: 'pending', at: iso(nowMs - 6 * hour) },
        { playerId: pid('davi'), status: 'pending', at: iso(nowMs - 3 * hour), asks: 6000 },
      ],
      note: 'Society 7, chuteira de society. Pagamos no dia, em Pix ou dinheiro.',
    },
    {
      kind: 'session',
      id: 'call-domingo-goleiro',
      groupId: seedIds.otherGroup,
      sessionId: 'session-domingo',
      role: 'goalkeeper',
      spots: 1,
      pays: 4000,
      policy: {
        kind: 'all',
        rules: [
          { kind: 'signal', signal: 'identity' },
          { kind: 'minReliability', percent: 85 },
        ],
      },
      status: 'open',
      openedAt: iso(nowMs - 3 * hour),
      note: 'Futsal cedo, campo coberto. Pagamos na hora, por Pix.',
      /* The Sunday organizer saw Tiago's post and asked him: his move. */
      applications: [
        {
          playerId: pid('tiago'),
          status: 'invited',
          at: iso(nowMs - 2 * hour),
          invitedBy: pid('yuri'),
        },
      ],
    },
    {
      kind: 'session',
      id: 'call-domingo-linha',
      groupId: seedIds.otherGroup,
      sessionId: 'session-domingo',
      role: 'outfield',
      spots: 3,
      policy: { kind: 'signal', signal: 'phone' },
      status: 'open',
      openedAt: iso(nowMs - 30 * minute),
      applications: [],
    },
    {
      kind: 'competitionTeam',
      id: 'call-copa-botafogo',
      groupId: seedIds.group,
      competitionId: seedIds.competition,
      teamId: 'cup-botafogo',
      role: 'outfield',
      spots: 4,
      policy: { kind: 'signal', signal: 'phone' },
      status: 'open',
      openedAt: iso(nowMs - 2 * day),
      note: 'O Botafogo Praia ficou sem gente. Quatro rodadas pela frente.',
      applications: [{ playerId: pid('ze'), status: 'pending', at: iso(nowMs - day) }],
    },
    {
      kind: 'competitionEntry',
      id: 'call-verao-times',
      groupId: seedIds.group,
      competitionId: seedIds.summerCup,
      spots: 2,
      policy: { kind: 'signal', signal: 'phone' },
      status: 'open',
      openedAt: iso(nowMs - 6 * hour),
      note: 'Pontos corridos, jogos às terças à noite no Aterro.',
      applications: [
        {
          playerId: pid('renan'),
          teamName: 'Leme Society',
          status: 'pending',
          at: iso(nowMs - 4 * hour),
        },
      ],
    },
  ]

  /* Who told the network they are free. Posts lapse two weeks after they go up. */
  function freeToPlay(
    key: string,
    hoursAgo: number,
    post: Pick<SeedInput['availabilities'][number], 'role' | 'weekdays' | 'periods' | 'area'> & {
      note?: string
    },
  ): SeedInput['availabilities'][number] {
    const posted = nowMs - hoursAgo * hour
    return {
      id: `available-${key}`,
      playerId: pid(key),
      ...post,
      postedAt: iso(posted),
      until: iso(posted + 14 * day),
      status: 'open',
    }
  }
  const availabilities: SeedInput['availabilities'] = [
    freeToPlay('otavio', 30, {
      role: 'goalkeeper',
      weekdays: [0, 4, 6],
      periods: ['morning', 'evening'],
      area: 'Botafogo e Flamengo',
      note: 'Goleiro de futsal e society. Levo minhas luvas.',
    }),
    freeToPlay('renan', 50, {
      role: 'outfield',
      weekdays: [2, 4],
      periods: ['evening'],
      area: 'Zona Sul',
    }),
    freeToPlay('davi', 8, {
      role: 'either',
      weekdays: [4, 6],
      periods: ['afternoon', 'evening'],
      area: 'Laranjeiras',
      note: 'Jogo de meia, mas fecho o gol se faltar.',
    }),
    freeToPlay('wesley', 3, {
      role: 'goalkeeper',
      weekdays: [1, 3, 4],
      periods: ['evening'],
      area: 'Centro e Lapa',
    }),
    freeToPlay('tiago', 70, {
      role: 'goalkeeper',
      weekdays: [1, 3],
      periods: ['evening'],
      area: 'Centro',
    }),
  ]

  /*
   * Reviews: six teammates and an organizer, each reviewing twice, weeks
   * apart, so the trend has a past. Some also rate the groups of the player's
   * position. Guests have none, and Diego only two: too few to show.
   */
  const reviewers = ['leo', 'pedro', 'rafa', 'caio', 'bruno', 'lucas', 'marcos']
  /** A link for a review given `weeks` ago: always to something played just before it. */
  function aboutOf(
    index: number,
    weeks: number,
  ): { about?: SeedInput['reviews'][number]['about'] } {
    switch (index % 4) {
      case 0:
        return { about: { kind: 'session', sessionId: `session-past-${String(weeks + 1)}` } }
      case 1:
        return {
          about: { kind: 'competition', competitionId: seedIds.competition },
        }
      case 2:
        return { about: { kind: 'match', matchId: `match-${String(weeks + 1)}-1` } }
      default:
        return {}
    }
  }
  const reviews: SeedInput['reviews'] = squad
    .filter((person) => person.role !== 'guest')
    .flatMap((person) =>
      reviewers
        .filter((reviewer) => reviewer !== person.key)
        .filter((_, index) => person.key !== 'diego' || index < 2)
        .flatMap((reviewer, index) => {
          const base = levelOf(person)
          const detailed = index % 2 === 0
          /* A first round some two months ago and a second in the last weeks, spread by reviewer. */
          return [8 - (index % 3), 1 + (index % 3)].map((weeks, round) => {
            const overall = skillScore(base - (1 - round) * 3 + Math.floor(random() * 9) - 4)
            return {
              id: `review-${person.key}-${reviewer}-${String(round)}`,
              groupId: seedIds.group,
              playerId: pid(person.key),
              reviewerId: pid(reviewer),
              at: iso(nowMs - weeks * 7 * day + index * hour),
              voice: reviewer === 'leo' ? ('organizer' as const) : ('player' as const),
              /* The recent round says where some opinions came from (section 26, links). */
              ...(round === 1 ? aboutOf(index, weeks) : {}),
              overall,
              attributes: detailed
                ? Object.fromEntries(
                    groupsFor(person.position).map((group) => [
                      group,
                      {
                        kind: 'simple' as const,
                        value: skillScore(overall + Math.floor(random() * 13) - 6),
                      },
                    ]),
                  )
                : {},
            }
          })
        }),
    )

  for (const round of [1, 2]) {
    const when = nowMs - (16 - round * 7) * day
    ledger.push({
      id: `expense-copa-referee-${round}`,
      groupId: seedIds.group,
      at: iso(when),
      recordedBy: organizer,
      kind: 'expense',
      title: `Arbitragem da rodada ${round}`,
      category: 'referee',
      amount: 15000,
      paidBy: 'pot',
      date: calendarDay(when, 'America/Sao_Paulo'),
      method: 'equal',
      shares: [{ party: 'pot', amount: 15000 }],
      competitionId: seedIds.competition,
    })
  }
  ledger.push({
    id: 'expense-copa-trophy',
    groupId: seedIds.group,
    at: iso(nowMs - 12 * day),
    recordedBy: organizer,
    kind: 'expense',
    title: 'Troféu e medalhas',
    category: 'equipment',
    amount: 24000,
    paidBy: organizer,
    date: calendarDay(nowMs - 12 * day, 'America/Sao_Paulo'),
    method: 'equal',
    shares: ['leo', 'joao', 'marcos'].map((key) => ({ party: pid(key), amount: 8000 })),
    competitionId: seedIds.competition,
    note: 'Nota fiscal com o Leo.',
  })

  const churrasco = ['leo', 'pedro', 'joao', 'marcos']
  const pools: SeedInput['pools'] = [
    {
      id: 'pool-churrasco',
      groupId: seedIds.group,
      name: 'Churrasco de fim de ano',
      members: churrasco.map(pid),
      createdBy: organizer,
      createdAt: iso(nowMs - 5 * day),
    },
  ]
  ledger.push(
    {
      id: 'expense-churrasco-carne',
      groupId: seedIds.group,
      at: iso(nowMs - 4 * day),
      recordedBy: organizer,
      kind: 'expense',
      title: 'Carne e carvão',
      category: 'food',
      amount: 24000,
      paidBy: organizer,
      date: calendarDay(nowMs - 4 * day, 'America/Sao_Paulo'),
      method: 'equal',
      shares: churrasco.map((key) => ({ party: pid(key), amount: 6000 })),
      poolId: 'pool-churrasco',
    },
    {
      id: 'expense-churrasco-bebida',
      groupId: seedIds.group,
      at: iso(nowMs - 4 * day),
      recordedBy: organizer,
      kind: 'expense',
      title: 'Bebidas',
      category: 'food',
      amount: 12000,
      paidBy: pid('pedro'),
      date: calendarDay(nowMs - 4 * day, 'America/Sao_Paulo'),
      method: 'equal',
      shares: churrasco.map((key) => ({ party: pid(key), amount: 3000 })),
      poolId: 'pool-churrasco',
    },
  )

  /* Nando says he paid his month by Pix; the organizer has not looked yet. */
  const paymentClaims: SeedInput['paymentClaims'] = [
    {
      id: 'claim-month-nando',
      groupId: seedIds.group,
      playerId: pid('nando'),
      amount: 12000,
      method: 'pix',
      settles: 'charge-month-nando',
      at: iso(nowMs - day),
      state: 'pending',
    },
  ]

  /* A group's history in an older app's shape, apart from everything above: no id is shared. */
  const real = createMacacosSeed()
  /*
   * That group is one more of the organizer's, so it is in their
   * group switcher beside the invented ones. They run it and nothing else:
   * no attributes, no attendance, no match, so the roster's ratings,
   * rankings and totals stay what the export says. Only the count of members
   * gains one.
   */
  const organizerInReal: z.input<typeof Membership> = {
    id: 'membership-macacos-leo',
    groupId: macacosIds.group,
    playerId: organizer,
    role: 'admin',
    billing: 'dropIn',
    attributes: {},
    joinedAt: iso(nowMs - day),
  }

  const placed = seedPeople({
    someone: [...[...squad, ...outsiders, ...newcomers].map(toPlayer), ...real.someone],
    memberships: [...memberships, ...real.memberships, organizerInReal],
    photos: real.photos,
  })
  const seed = Seed.parse({
    players: [
      ...placed.players,
      {
        id: visitorId,
        firstName: 'Renan',
        lastName: 'Albuquerque',
        ageBand: 'adult',
        groupId: seedIds.group,
        personId: pid('renan'),
        linkedAt: iso(nowMs - 2 * hour),
        standing: { kind: 'visitor' },
      },
    ],
    people: placed.people,
    venues: [...venues, ...real.venues],
    venueChanges: [...venueChanges, ...real.venueChanges],
    clubs: real.clubs,
    bookings: [],
    venueMedia: [],
    groups: [...groups, ...real.groups],
    attributeChanges: [...attributeChanges, ...real.attributeChanges],
    invites,
    sessions: [...sessions, ...real.sessions],
    attendances: [...attendances, ...real.attendances],
    teams: [...teams, ...real.teams],
    tallies,
    ties,
    matches: [...matches, ...real.matches],
    matchEvents: [...matchEvents, ...real.matchEvents],
    ledger,
    paymentClaims,
    attachments: [],
    photos: placed.photos,
    mediaFiles: [],
    media: [],
    mediaNotes: [],
    pools,
    competitions,
    rulings,
    competitionLog,
    noticesSeen: [],
    series,
    polls: [...polls, ...real.polls],
    competitionPolls,
    vouches,
    openCalls,
    availabilities,
    reviews,
    overrides: [],
  } satisfies SeedInput)
  const media = createMediaSeed({
    session: seed.sessions.find((row) => row.id === seedIds.lastSession),
    competition: seed.competitions.find((row) => row.id === seedIds.competition),
    matches: seed.matches,
    events: seed.matchEvents,
    organizer: PlayerId.parse(organizer),
    player: PlayerId.parse(pid('pedro')),
  })
  const next = seed.sessions.find((row) => row.id === seedIds.nextSession)
  const places = createVenueSeed({
    now: nowMs,
    venues: seed.venues,
    organizer,
    manager: macacosIds.admin,
    groups: { thursday: seedIds.group, sunday: seedIds.otherGroup, macacos: macacosIds.group },
    nextSession: next ?? { id: seedIds.nextSession, venueId: '', startsAt: iso(kickoff) },
  })
  /* Then, as the row upgrades in release order, each player's overall stored. */
  const db = createDb({
    seed: () =>
      Seed.parse({
        ...seed,
        ...media,
        mediaFiles: [...media.mediaFiles, ...places.mediaFiles],
        bookings: places.bookings,
        venueMedia: places.venueMedia,
      }),
  })
  storeOveralls(db)
  /*
   * Each group's organizers counted from its creation, and each closed vote
   * with those its group had at its close (decision 68), as a store that
   * always wrote them would hold.
   */
  startOrganizerLogs(db, (group) => group.createdAt)
  for (const poll of db.rows('polls')) {
    if (poll.kind !== 'bestPlayer' || poll.status !== 'closed') continue
    const session = db.get('sessions', poll.sessionId)
    if (session === undefined) continue
    db.put('polls', {
      ...poll,
      voices: voicesOfGroupAt(db, session.groupId, pollClosesAt(poll, session)),
    })
  }
  return Seed.parse(Object.fromEntries(resourceNames.map((name) => [name, db.rows(name)])))
}

/** For tests: a fixed "now" so output never changes. */
export const fixedNow = Instant.parse('2026-11-17T15:00:00.000Z')

/** A lineup with these people in its places, in order, and nobody on the bench. */
function rosterLineup(ids: readonly string[], size: TeamSize) {
  const lineup = emptyLineup(size)
  return { ...lineup, slots: lineup.slots.map((_, index) => ids[index] ?? null) }
}
