import {
  Attributes,
  CountryCode,
  Formation,
  type Membership,
  type Player,
  type PlaystyleIcon,
  type Position,
  birthDateOf,
  defaultPosition,
  emptyLineup,
  groupValue,
  minutesBetween,
  skillScore,
  storedBilling,
  maxMarkdownLength,
  maxRanked,
  otherPositionLimit,
  outfieldCount,
  playstyleAboutLength,
  playstyleLabelLength,
  playstyleLimit,
  type AttributeGroup,
  type TeamSize,
} from '@repo/domain'
import { z } from 'zod'
import { macacosIds } from '../ids'
import { spreadOverall } from '@repo/rules/stored-overall'
import { type SeedInput } from '@repo/rules/store-shape'
import { type SeedSomeone } from '../seed-people'
import exported from './firestore-export.json' with { type: 'json' }

/*
 * A group's history in the shape of the app a real group used before: the
 * people, how the organizers rate them and how that changed, and seven peladas
 * with their teams, lineups and every goal. `firestore-export.json` is that
 * app's Firestore export cut down to what is read here, with its people
 * invented (names, birth dates, height and weight; no photos) and the days'
 * write-ups replaced (C29.3): the shapes and the numbers stay, nobody real is
 * in it. This file is where the old shape becomes this domain's, so a change
 * to the domain shows up here as a type error and not as stale data.
 *
 * Unlike the invented scenario beside it, nothing here moves with `now`:
 * these days happened when they happened.
 *
 * Left behind, because nothing here holds it: where exactly a player stood on
 * the pitch (only the formation and the order within a line are kept), and
 * other positions beyond the limit. The old app's one test championship and
 * its users are not in the file at all.
 */

const Stats = z.record(z.string(), z.number())
type Stats = z.infer<typeof Stats>

const OldLineup = z.object({
  formation: z.string().nullable(),
  starting: z.array(z.object({ id: z.string(), x: z.number(), y: z.number() })),
  bench: z.array(z.string()),
})
type OldLineup = z.infer<typeof OldLineup>

const OldEvent = z.object({
  id: z.string(),
  type: z.enum(['goal', 'own_goal', 'time']),
  minute: z.number().int().min(0),
  descriptionMarkdown: z.string(),
  /** The team the line counted for: for an own goal, NOT the team of who put it in. */
  teamId: z.string().optional(),
  scorerId: z.string().optional(),
  assisterId: z.string().optional(),
})
type OldEvent = z.infer<typeof OldEvent>

const OldSide = z.object({ id: z.string(), lineup: OldLineup })

const OldMatch = z.object({
  id: z.string(),
  expectedStart: z.string(),
  actualStart: z.string().nullable(),
  actualEnd: z.string().nullable(),
  /** What the old app stored. Here a score is counted from the goals: see `eventsOf`. */
  score: z.object({ team1: z.number().int(), team2: z.number().int() }),
  team1: OldSide,
  team2: OldSide,
  events: z.array(OldEvent),
})
type OldMatch = z.infer<typeof OldMatch>

const OldTeam = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  playerIds: z.array(z.string()),
  defaultLineup: OldLineup,
})
type OldTeam = z.infer<typeof OldTeam>

const OldSession = z.object({
  id: z.string(),
  name: z.string(),
  expectedStart: z.string(),
  /** The day's write-up; "" when nobody wrote one. */
  descriptionMarkdown: z.string(),
  playersPerTeam: z.number().int(),
  matchMinutes: z.number().int(),
  participantPlayerIds: z.array(z.string()),
  bestPlayersRankingIds: z.array(z.string()),
  teams: z.array(OldTeam),
  matches: z.array(OldMatch),
})

const OldPlayer = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  commonName: z.string(),
  role: z.enum(['admin', 'member', 'guest']),
  position: z.string(),
  alternatePositions: z.array(z.string()),
  preferredFoot: z.string(),
  weakFootAbility: z.number(),
  skillMoves: z.number(),
  height: z.number(),
  weight: z.number(),
  /** "MM/DD/YYYY 12:00:00 AM", or empty. */
  birthdate: z.string(),
  countryCode: z.string(),
  team: z.string(),
  /** The one number the old app showed. Read only where no group was rated: see `ratingOf`. */
  overallRating: z.number(),
  playerAbilities: z.array(
    z.object({ id: z.string(), label: z.string(), description: z.string(), icon: z.string() }),
  ),
  /** The size of the photo in `apps/web/public/seed-photos`, when there is one: none now. */
  photoBytes: z.number().int().positive().nullable(),
  stats: Stats,
  statsHistory: z.array(z.object({ date: z.string(), stats: Stats })),
})
type OldPlayer = z.infer<typeof OldPlayer>

const Export = z.object({
  location: z.object({
    displayName: z.string(),
    formattedAddress: z.string(),
    websiteURI: z.string(),
    nationalPhoneNumber: z.string(),
  }),
  players: z.array(OldPlayer),
  sessions: z.array(OldSession),
})

const photoPrefix = 'photo-macacos-'

/**
 * Where the bytes of a seeded photo are served from, for a file store that
 * does not have them: nobody uploaded these. `undefined` for any other photo.
 */
export function seedPhotoPath(photoId: string): string | undefined {
  return photoId.startsWith(photoPrefix) ? `/seed-photos/${photoId}.webp` : undefined
}

const minute = 60_000
const day = 24 * 60 * minute

function iso(time: number): string {
  return new Date(time).toISOString()
}

/** Trimmed, or nothing when there is nothing left: the old app stored "" for unknown. */
function text(value: string, max: number): string | undefined {
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed.slice(0, max).trim()
}

/** A whole number inside a range, or nothing: the old app stored 0 for unknown. */
function within(value: number, min: number, max: number): number | undefined {
  return Number.isInteger(value) && value >= min && value <= max ? value : undefined
}

const positions: Partial<Record<string, Position>> = {
  GK: 'goalkeeper',
  CB: 'centreBack',
  RB: 'rightBack',
  LB: 'leftBack',
  CDM: 'defensiveMidfielder',
  CM: 'centralMidfielder',
  CAM: 'attackingMidfielder',
  RM: 'rightMidfielder',
  LM: 'leftMidfielder',
  RW: 'rightWinger',
  LW: 'leftWinger',
  CF: 'secondStriker',
  ST: 'striker',
}

/** The old app drew Material icons; each becomes the nearest of ours. */
const icons: Partial<Record<string, PlaystyleIcon>> = {
  snooze: 'clock',
  balance: 'scale',
  auto_fix_high: 'wand',
  location_city: 'building',
  broken_image: 'bone',
  ac_unit: 'snowflake',
  calculate: 'calculator',
  sports_esports: 'gamepad',
  shuffle: 'shuffle',
  shield: 'shield',
  stars: 'star',
  school: 'graduation',
  visibility_off: 'eyeOff',
  fireplace: 'flame',
  verified: 'badgeCheck',
  bolt: 'bolt',
  face: 'smile',
  clean_hands: 'handshake',
  attach_money: 'money',
  edit: 'pen',
  campaign: 'megaphone',
  perm_scan_wifi: 'wifiOff',
  local_activity: 'ticket',
  sports_soccer: 'ball',
  do_not_disturb: 'ban',
  volume_up: 'volume',
  local_hospital: 'hospital',
  theater_comedy: 'drama',
  directions_bike: 'bike',
  directions_run: 'footprints',
  business_center: 'briefcase',
  foundation: 'bricks',
  directions: 'signpost',
  mic: 'mic',
}

/**
 * The same keys with each value mapped. `Object.entries` widens keys to
 * string, so this is the one place they are narrowed back.
 */
function mapValues<Key extends string, In, Out>(
  record: Record<Key, In>,
  map: (value: In) => Out,
): Record<Key, Out> {
  return Object.fromEntries(
    Object.entries<In>(record).map(([key, value]) => [key, map(value)]),
  ) as Record<Key, Out>
}

/**
 * One group of attributes. The old app kept a total per group beside its
 * details, edited apart, and 0 for what nobody rated. The total is what
 * people saw and argued about, so it is what is kept: a total of 0 is
 * "unknown", and the details are taken only where they add up to it here.
 * Elsewhere they were never brought in line with the total, and the group is
 * that one number.
 */
function groupOf<Name extends string>(
  stats: Stats,
  group: AttributeGroup,
  total: string,
  details: Record<Name, string>,
) {
  const value = stats[total] ?? 0
  if (value === 0) return undefined
  const values = mapValues(details, (key) => stats[key] ?? 0)
  /* Details that all repeat the total were never set one by one. */
  const told = Object.values<number>(values).some((score) => score !== value)
  const detailed = Attributes.safeParse({ [group]: { kind: 'detailed', values } })
  return told && detailed.success && groupValue(detailed.data, group) === value
    ? { kind: 'detailed' as const, values }
    : { kind: 'simple' as const, value }
}

function attributesOf(stats: Stats): z.input<typeof Attributes> {
  const pace = groupOf(stats, 'pace', 'pac', {
    acceleration: 'acceleration',
    sprintSpeed: 'sprintSpeed',
  })
  const shooting = groupOf(stats, 'shooting', 'sho', {
    attackPositioning: 'positioning',
    finishing: 'finishing',
    shotPower: 'shotPower',
    longShots: 'longShots',
    volleys: 'volleys',
    penalties: 'penalties',
  })
  const passing = groupOf(stats, 'passing', 'pas', {
    vision: 'vision',
    crossing: 'crossing',
    freeKickAccuracy: 'freeKickAccuracy',
    shortPassing: 'shortPassing',
    longPassing: 'longPassing',
    curve: 'curve',
  })
  const dribbling = groupOf(stats, 'dribbling', 'dri', {
    agility: 'agility',
    balance: 'balance',
    reactions: 'reactions',
    ballControl: 'ballControl',
    closeControl: 'dribbling',
    composure: 'composure',
  })
  const defending = groupOf(stats, 'defending', 'def', {
    interceptions: 'interceptions',
    headingAccuracy: 'headingAccuracy',
    defensiveAwareness: 'defensiveAwareness',
    standingTackle: 'standingTackle',
    slidingTackle: 'slidingTackle',
  })
  const physical = groupOf(stats, 'physical', 'phy', {
    jumping: 'jumping',
    stamina: 'stamina',
    strength: 'strength',
    aggression: 'aggression',
  })
  const goalkeeping = groupOf(stats, 'goalkeeping', 'gol', {
    diving: 'gkDiving',
    handling: 'gkHandling',
    kicking: 'gkKicking',
    reflexes: 'gkReflexes',
    keeperPositioning: 'gkPositioning',
  })
  return {
    ...(pace === undefined ? {} : { pace }),
    ...(shooting === undefined ? {} : { shooting }),
    ...(passing === undefined ? {} : { passing }),
    ...(dribbling === undefined ? {} : { dribbling }),
    ...(defending === undefined ? {} : { defending }),
    ...(physical === undefined ? {} : { physical }),
    ...(goalkeeping === undefined ? {} : { goalkeeping }),
  }
}

/**
 * How the organizers rate someone now. A few were only ever given an overall:
 * it is spread over their position's groups, so their groups show too.
 * Elsewhere the old overall is not kept: it weighed the groups its own way.
 * Either way the overall stored is what the groups add up to
 * (`storeOveralls`, when the seed is folded).
 */
function ratingOf(old: OldPlayer): z.input<typeof Attributes> {
  const rated = attributesOf(old.stats)
  const overall = within(Math.round(old.overallRating), 1, 100)
  if (Object.keys(rated).length > 0 || overall === undefined) return rated
  return spreadOverall({}, positionOf(old), skillScore(overall))
}

function positionOf(old: OldPlayer): Position {
  return positions[old.position] ?? defaultPosition(false)
}

/** 1 January is what the old app stored when only the year was known. */
function birthDateFrom(value: string): string | undefined {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value)
  if (parts === null) return undefined
  const [month, dayOfMonth, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  return month === 1 && dayOfMonth === 1
    ? birthDateOf({ year })
    : birthDateOf({ year, month, day: dayOfMonth })
}

function playerOf(old: OldPlayer): SeedSomeone {
  const firstName = text(old.firstName, 40)
  const lastName = text(old.lastName, 40)
  const called = text(old.commonName, 40)
  const position = positionOf(old)
  const others = [
    ...new Set(old.alternatePositions.flatMap((code) => positions[code] ?? [])),
  ].filter((other) => other !== position)
  const country = CountryCode.safeParse(old.countryCode)
  const foot =
    old.preferredFoot === 'left' || old.preferredFoot === 'right' ? old.preferredFoot : undefined
  const birthDate = birthDateFrom(old.birthdate)
  const weakFoot = within(old.weakFootAbility, 1, 5)
  const skillMoves = within(old.skillMoves, 1, 5)
  const heightCm = within(old.height, 120, 230)
  const weightKg = within(old.weight, 30, 200)
  const club = text(old.team, 40)
  const record: z.input<typeof Player> = {
    id: old.id,
    /* Many were only ever entered by the name they go by. */
    firstName: firstName ?? called ?? old.id,
    ...(lastName === undefined ? {} : { lastName }),
    ...(firstName === undefined || called === undefined || called === firstName
      ? {}
      : { nickname: called }),
    position,
    ageBand: 'adult',
    ...(birthDate === undefined ? {} : { birthDate }),
    ...(country.success ? { country: country.data } : {}),
    ...(foot === undefined ? {} : { foot }),
    ...(weakFoot === undefined ? {} : { weakFoot }),
    ...(heightCm === undefined ? {} : { heightCm }),
    ...(weightKg === undefined ? {} : { weightKg }),
    ...(others.length === 0 ? {} : { otherPositions: others.slice(0, otherPositionLimit) }),
    ...(skillMoves === undefined ? {} : { skillMoves }),
    ...(club === undefined ? {} : { club }),
    ...(old.photoBytes === null ? {} : { photo: `${photoPrefix}${old.id}` }),
  }
  return { record, account: old.role === 'guest' ? 'guest' : 'claimed' }
}

function playstylesOf(old: OldPlayer): NonNullable<z.input<typeof Membership>['playstyles']> {
  return old.playerAbilities.slice(0, playstyleLimit).flatMap((ability) => {
    const label = text(ability.label, playstyleLabelLength)
    if (label === undefined) return []
    const about = text(ability.description, playstyleAboutLength)
    return [
      {
        id: ability.id,
        label,
        ...(about === undefined ? {} : { about }),
        icon: icons[ability.icon] ?? 'star',
      },
    ]
  })
}

/**
 * A lineup from free positions on a pitch: the goal is whoever stood nearest
 * their own line, the others fill the formation's lines from the back, each
 * line from the left. Someone who is not a player any more leaves their place
 * empty. `rest` are the others of the team: they sit on the bench.
 */
function lineupOf(
  old: OldLineup,
  size: number,
  known: ReadonlySet<string>,
  rest: readonly string[] = [],
): SeedInput['teams'][number]['lineup'] {
  const stated = Formation.safeParse((old.formation ?? '').split('-').map(Number))
  const fits = stated.success && outfieldCount(stated.data) === old.starting.length - 1
  const formation = fits
    ? stated.data
    : emptyLineup(teamSize(old.starting.length || size)).formation
  const byDepth = [...old.starting].sort((a, b) => a.y - b.y)
  const ordered = byDepth.slice(0, 1)
  let taken = 1
  for (const width of formation) {
    ordered.push(...byDepth.slice(taken, taken + width).sort((a, b) => a.x - b.x))
    taken += width
  }
  const slots = Array.from({ length: 1 + outfieldCount(formation) }, (_, index) => {
    const id = ordered[index]?.id
    return id !== undefined && known.has(id) ? id : null
  })
  const placed = new Set(slots)
  const bench = [...new Set([...old.bench, ...rest])].filter(
    (id) => known.has(id) && !placed.has(id),
  )
  return { formation, slots, bench }
}

function teamSize(size: number): TeamSize {
  return Math.min(11, Math.max(2, size))
}

/** A mark that closes a stretch of play reads before one that opens the next, at the same minute. */
function timeRank(event: OldEvent): number {
  if (event.type !== 'time') return 0
  return /^(fim|intervalo)/i.test(event.descriptionMarkdown.trim()) ? 1 : 2
}

type NewEvent = SeedInput['matchEvents'][number]
/** What a line says, before it is given its place in the log. */
type Line = NewEvent extends infer Event
  ? Event extends NewEvent
    ? Omit<Event, 'id' | 'matchId' | 'at' | 'seq' | 'recordedBy' | 'source' | 'status'>
    : never
  : never

/**
 * A match's log. Goals keep their minute, scorer, assist and telling; marks of
 * time become `time` moments (the minute counts from 1 here, so the kickoff is
 * minute 1). An own goal changes hands: the old app filed it under the team it
 * counted for, this one under the team of who put it in. Where the old app's
 * stored score has more goals than it has lines for, the missing ones are
 * added as goals nobody is named for, so the result stays what it was.
 */
function eventsOf(
  match: OldMatch,
  known: ReadonlySet<string>,
  startedAt: number,
): SeedInput['matchEvents'] {
  const sides = [match.team1.id, match.team2.id] as const
  function other(teamId: string): string {
    return teamId === sides[0] ? sides[1] : sides[0]
  }
  const ordered = [...match.events].sort(
    (a, b) => a.minute - b.minute || timeRank(a) - timeRank(b) || a.id.localeCompare(b.id),
  )
  const lines: { id: string; line: Line }[] = []
  const counted = new Map<string, number>()
  for (const event of ordered) {
    const description = text(event.descriptionMarkdown, maxMarkdownLength)
    const told = {
      minute: Math.max(1, event.minute),
      ...(description === undefined ? {} : { description }),
    }
    if (event.type === 'time') {
      lines.push({ id: event.id, line: { type: 'moment', kind: 'time', players: [], ...told } })
      continue
    }
    if (event.teamId === undefined) continue
    counted.set(event.teamId, (counted.get(event.teamId) ?? 0) + 1)
    const scorer =
      event.scorerId !== undefined && known.has(event.scorerId) ? event.scorerId : undefined
    if (event.type === 'own_goal') {
      lines.push({
        id: event.id,
        line: {
          type: 'ownGoal',
          teamId: other(event.teamId),
          ...(scorer === undefined ? {} : { playerId: scorer }),
          ...told,
        },
      })
      continue
    }
    const assist =
      event.assisterId !== undefined && known.has(event.assisterId) && event.assisterId !== scorer
        ? event.assisterId
        : undefined
    lines.push({
      id: event.id,
      line: {
        type: 'goal',
        teamId: event.teamId,
        ...(scorer === undefined ? {} : { scorerId: scorer }),
        ...(assist === undefined ? {} : { assistId: assist }),
        ...told,
      },
    })
  }
  for (const [teamId, stored] of [
    [sides[0], match.score.team1],
    [sides[1], match.score.team2],
  ] as const) {
    for (let missing = counted.get(teamId) ?? 0; missing < stored; missing++) {
      lines.push({
        id: `macacos-goal-${match.id}-${teamId}-${missing}`,
        line: { type: 'goal', teamId },
      })
    }
  }
  return lines.map(({ id, line }, seq) => ({
    ...line,
    id,
    matchId: match.id,
    /* The log is read in the order of `at`: one second apart, in the order above. */
    at: iso(startedAt + seq * 1000),
    seq,
    recordedBy: macacosIds.admin,
    source: 'admin',
    status: 'official',
  }))
}

/** The rows this scenario adds to the seed. */
export type MacacosSeed = {
  /** Who is in the group, as `seedPeople` writes them. */
  someone: SeedSomeone[]
  memberships: z.input<typeof Membership>[]
} & Pick<
  SeedInput,
  | 'venues'
  | 'venueChanges'
  | 'clubs'
  | 'groups'
  | 'attributeChanges'
  | 'sessions'
  | 'attendances'
  | 'teams'
  | 'matches'
  | 'matchEvents'
  | 'photos'
  | 'polls'
>

export function createMacacosSeed(): MacacosSeed {
  const old = Export.parse(exported)
  const known = new Set(old.players.map((player) => player.id))
  const admin = macacosIds.admin
  const firstRated = Math.min(
    ...old.players.flatMap((player) => player.statsHistory.map((entry) => Date.parse(entry.date))),
  )
  const createdAt = iso(firstRated)

  /* "Rua, numero – Bairro, Cidade – UF, CEP" */
  const [street, area = ''] = old.location.formattedAddress.split(' – ')
  const [neighborhood, city] = area.split(', ')
  const phone = old.location.nationalPhoneNumber.replace(/\D/g, '')
  const venues: MacacosSeed['venues'] = [
    {
      id: macacosIds.venue,
      name: old.location.displayName,
      neighborhood: text(neighborhood ?? '', 60) ?? 'Rio de Janeiro',
      city: text(city ?? '', 60) ?? 'Rio de Janeiro',
      ...(street === undefined ? {} : { address: street }),
      courts: [
        {
          id: macacosIds.court,
          name: 'Campo 1',
          format: 'society',
          playersPerTeam: 7,
          surface: 'syntheticGrass',
          covered: false,
        },
        {
          id: macacosIds.secondCourt,
          name: 'Campo 2',
          format: 'society',
          playersPerTeam: 5,
          surface: 'syntheticGrass',
          covered: true,
        },
      ],
      /* Invented from here on: the export has the place's name, address and phone only. */
      hours: [1, 2, 3, 4, 5]
        .map((weekday) => ({ weekday, opens: '07:00', closes: '23:00' }))
        .concat([
          { weekday: 6, opens: '08:00', closes: '22:00' },
          { weekday: 0, opens: '08:00', closes: '20:00' },
        ]),
      amenities: ['parking', 'changingRooms', 'showers', 'lighting', 'bar', 'barbecue'],
      contact: {
        ...(phone.length >= 8 ? { phone: `55${phone}` } : {}),
        website: old.location.websiteURI,
      },
      claim: { kind: 'claimed', clubId: macacosIds.club, claimedAt: createdAt },
      /* About where Rua Pacheco Leao ends, at the Horto. A manager moves the pin. */
      location: { lat: -22.9618, lng: -43.2445 },
      staff: [
        { id: 'staff-macacos-1', name: 'Dona Lúcia', role: 'reception', phone: `55${phone}` },
        {
          id: 'staff-macacos-2',
          name: 'Seu Jorge',
          role: 'maintenance',
          phone: '5521999990202',
          whatsapp: true,
        },
        { id: 'staff-macacos-3', name: 'Paulo Apito', role: 'referee', phone: '5521999990303' },
      ],
      rates: [
        {
          id: 'rate-macacos-day',
          weekdays: [1, 2, 3, 4, 5],
          from: '07:00',
          until: '17:00',
          hourly: 18000,
        },
        {
          id: 'rate-macacos-night',
          weekdays: [1, 2, 3, 4, 5],
          from: '17:00',
          until: '23:00',
          hourly: 28000,
        },
        {
          id: 'rate-macacos-weekend',
          weekdays: [0, 6],
          from: '08:00',
          until: '22:00',
          hourly: 32000,
        },
        {
          id: 'rate-macacos-small',
          courtId: macacosIds.secondCourt,
          weekdays: [1, 2, 3, 4, 5],
          from: '17:00',
          until: '23:00',
          hourly: 20000,
        },
      ],
    },
  ]

  const groups: MacacosSeed['groups'] = [
    {
      id: macacosIds.group,
      name: 'Fut Macacos',
      shortName: 'Macacos',
      icon: 'leaf',
      /* Sundays, late afternoon: when all seven days were played. */
      slots: [
        {
          id: 'slot-macacos',
          weekday: 0,
          startTime: '17:30',
          durationMinutes: 120,
          venueId: macacosIds.venue,
          courtId: macacosIds.court,
        },
      ],
      monthlyFee: 0,
      dropInFee: 0,
      entryPolicy: { kind: 'open' },
      createdAt,
    },
  ]

  const memberships: MacacosSeed['memberships'] = []
  const attributeChanges: MacacosSeed['attributeChanges'] = []
  const photos: MacacosSeed['photos'] = []
  for (const player of old.players) {
    const membershipId = `membership-macacos-${player.id}`
    const playstyles = playstylesOf(player)
    memberships.push({
      id: membershipId,
      groupId: macacosIds.group,
      playerId: player.id,
      /* The old app's own marks: its organizer made 26 of them guests ("Convidado"). */
      role: player.role,
      /* The old app knew nothing of fees: how each one pays is not set. */
      billing: storedBilling('unset'),
      attributes: ratingOf(player),
      ...(playstyles.length === 0 ? {} : { playstyles }),
      joinedAt: player.statsHistory[0]?.date ?? createdAt,
    })
    /* The old app kept a snapshot per edit: each one that differs from the last is a change. */
    let before: z.input<typeof Attributes> = {}
    player.statsHistory.forEach((entry, index) => {
      const after = attributesOf(entry.stats)
      if (JSON.stringify(after) === JSON.stringify(before)) return
      attributeChanges.push({
        id: `macacos-change-${player.id}-${index}`,
        groupId: macacosIds.group,
        membershipId,
        playerId: player.id,
        before,
        after,
        /* Each was one save in the old app: a snapshot of its own, never merged by time. */
        batchId: `macacos-save-${player.id}-${String(index)}`,
        by: admin,
        at: entry.date,
      })
      before = after
    })
    if (player.photoBytes !== null) {
      photos.push({
        id: `${photoPrefix}${player.id}`,
        playerId: player.id,
        contentType: 'image/webp',
        size: player.photoBytes,
        uploadedBy: admin,
        at: createdAt,
      })
    }
  }

  const sessions: MacacosSeed['sessions'] = []
  const attendances: MacacosSeed['attendances'] = []
  const teams: MacacosSeed['teams'] = []
  const matches: MacacosSeed['matches'] = []
  const matchEvents: MacacosSeed['matchEvents'] = []
  const polls: MacacosSeed['polls'] = []
  for (const session of old.sessions) {
    const start = Date.parse(session.expectedStart)
    const present = session.participantPlayerIds.filter((id) => known.has(id))
    const name = text(session.name, 60)
    const description = text(session.descriptionMarkdown, maxMarkdownLength)
    const size = teamSize(session.playersPerTeam)
    /* The old app kept no length for a day: it lasted until its last match ended. */
    const lastEnd = Math.max(
      ...session.matches.map((match) => {
        const kickOff = Date.parse(match.actualStart ?? match.expectedStart)
        return match.actualEnd === null
          ? kickOff + session.matchMinutes * minute
          : Date.parse(match.actualEnd)
      }),
    )
    const durationMinutes = Number.isFinite(lastEnd)
      ? minutesBetween(session.expectedStart, iso(lastEnd))
      : undefined
    sessions.push({
      id: session.id,
      groupId: macacosIds.group,
      ...(name === undefined ? {} : { name }),
      ...(description === undefined ? {} : { description }),
      venueId: macacosIds.venue,
      courtId: macacosIds.court,
      startsAt: session.expectedStart,
      ...(durationMinutes === undefined ? {} : { durationMinutes }),
      playersPerTeam: size,
      matchMinutes: Math.min(180, Math.max(1, session.matchMinutes)),
      /* Whoever played had a place: nobody is left waiting in line. */
      capacity: Math.max(present.length, size * 2),
      courtCost: 0,
      status: 'finished',
    })
    present.forEach((playerId, index) => {
      attendances.push({
        id: `macacos-attendance-${session.id}-${playerId}`,
        sessionId: session.id,
        playerId,
        answer: 'in',
        answeredAt: iso(start - 2 * day + index * minute),
        present: true,
      })
    })

    /* A team the old app left unnamed stays so: it is called by its place. */
    function sheetOf(team: OldTeam) {
      const name = text(team.name, 24)
      return {
        ...(name === undefined ? {} : { name }),
        colours: [team.color.toLowerCase()],
      }
    }
    function sideSheetOf(team: OldTeam) {
      const sheet = sheetOf(team)
      return 'name' in sheet ? sheet : { ...sheet, ordinal: session.teams.indexOf(team) + 1 }
    }
    session.teams.forEach((team, order) => {
      teams.push({
        ...sheetOf(team),
        id: team.id,
        sessionId: session.id,
        lineup: lineupOf(team.defaultLineup, size, known, team.playerIds),
        order,
        cardOrder: team.playerIds.filter((id) => known.has(id)),
      })
    })

    for (const match of session.matches) {
      const home = session.teams.find((team) => team.id === match.team1.id)
      const away = session.teams.find((team) => team.id === match.team2.id)
      if (home === undefined || away === undefined) continue
      const startedAt = Date.parse(match.actualStart ?? match.expectedStart)
      matches.push({
        id: match.id,
        context: {
          kind: 'session',
          sessionId: session.id,
          sides: {
            home: { ...sideSheetOf(home), lineup: lineupOf(match.team1.lineup, size, known) },
            away: { ...sideSheetOf(away), lineup: lineupOf(match.team2.lineup, size, known) },
          },
        },
        homeTeamId: match.team1.id,
        awayTeamId: match.team2.id,
        status: 'finished',
        scheduledAt: match.expectedStart,
        /* When it was due, where nobody ran the clock: it puts the day's matches in order. */
        startedAt: iso(startedAt),
        /*
         * The clock's end where it ran. Otherwise the old app kept each day's
         * length as `matchMinutes`, edited to what was played (76, not a round
         * plan), so the match ended that long after its start.
         */
        endedAt: match.actualEnd ?? iso(startedAt + session.matchMinutes * minute),
      })
      matchEvents.push(...eventsOf(match, known, startedAt))
    }

    /* The old app kept one ranking of the day's best, the organizer's. */
    const ranking = session.bestPlayersRankingIds.filter((id) => known.has(id)).slice(0, maxRanked)
    if (ranking.length > 0) {
      polls.push({
        id: `macacos-poll-${session.id}`,
        sessionId: session.id,
        kind: 'bestPlayer',
        status: 'closed',
        ballots: [{ voterId: admin, voice: 'organizer', ranking, at: iso(start + day) }],
      })
    }
  }

  return {
    someone: old.players.map(playerOf),
    venues,
    venueChanges: [
      {
        id: 'macacos-venue-created',
        venueId: macacosIds.venue,
        by: admin,
        at: createdAt,
        kind: 'created',
      },
    ],
    clubs: [{ id: macacosIds.club, name: 'Clube dos Macacos', managers: [admin] }],
    groups,
    memberships,
    attributeChanges,
    sessions,
    attendances,
    teams,
    matches,
    matchEvents,
    photos,
    polls,
  }
}
