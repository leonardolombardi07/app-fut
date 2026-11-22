import {
  Attendance,
  Competition,
  Group,
  Instant,
  Invite,
  LedgerEntry,
  Match,
  MatchEvent,
  Membership,
  OpenCall,
  PeerRating,
  Player,
  PolicyOverride,
  Poll,
  Session,
  SessionTeam,
  TeamId,
  Venue,
  Vouch,
  generateRoundRobin,
  type Kit,
  type Position,
} from '@repo/domain'
import { z } from 'zod'

/*
 * One seed scenario: a Thursday pelada in Rio with history, money, a small
 * championship and network activity. Ids are fixed and all dates derive from
 * `now`, so the same `now` always produces the same data.
 */

export const Seed = z.object({
  players: z.array(Player),
  venues: z.array(Venue),
  groups: z.array(Group),
  memberships: z.array(Membership),
  invites: z.array(Invite),
  sessions: z.array(Session),
  attendances: z.array(Attendance),
  teams: z.array(SessionTeam),
  matches: z.array(Match),
  matchEvents: z.array(MatchEvent),
  ledger: z.array(LedgerEntry),
  competitions: z.array(Competition),
  polls: z.array(Poll),
  vouches: z.array(Vouch),
  openCalls: z.array(OpenCall),
  peerRatings: z.array(PeerRating),
  overrides: z.array(PolicyOverride),
})
export type Seed = z.infer<typeof Seed>
export type SeedInput = z.input<typeof Seed>

/** The four people the "act as" switcher can impersonate. */
export const personas = {
  organizer: 'player-leo',
  player: 'player-pedro',
  guest: 'player-vini',
  goalkeeper: 'player-tiago',
} as const
export type Persona = keyof typeof personas

export const seedIds = {
  group: 'group-quinta',
  otherGroup: 'group-domingo',
  nextSession: 'session-next',
  lastSession: 'session-past-1',
  invite: 'quinta-aterro',
  expiredInvite: 'convite-antigo',
  groupInvite: 'grupo-quinta',
  competition: 'copa-do-aterro',
  knockout: 'mata-mata-do-aterro',
} as const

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
    position: 'midfielder',
    rating: 4,
    billing: 'monthly',
    role: 'admin',
    account: 'verified',
  },
  {
    key: 'pedro',
    name: 'Pedro Henrique',
    nickname: 'Pedro',
    position: 'forward',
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
    position: 'defender',
    rating: 4,
    billing: 'monthly',
  },
  {
    key: 'rafa',
    name: 'Rafael Souza',
    nickname: 'Rafa',
    position: 'midfielder',
    rating: 3.5,
    billing: 'monthly',
  },
  { key: 'bruno', name: 'Bruno Carvalho', position: 'defender', rating: 3, billing: 'monthly' },
  { key: 'caio', name: 'Caio Mendes', position: 'forward', rating: 4, billing: 'monthly' },
  { key: 'diego', name: 'Diego Ramos', position: 'midfielder', rating: 3, billing: 'dropIn' },
  {
    key: 'edu',
    name: 'Eduardo Pires',
    nickname: 'Edu',
    position: 'defender',
    rating: 2.5,
    billing: 'monthly',
  },
  { key: 'felipe', name: 'Felipe Castro', position: 'forward', rating: 3.5, billing: 'dropIn' },
  {
    key: 'gabriel',
    name: 'Gabriel Nunes',
    nickname: 'Gabi',
    position: 'midfielder',
    rating: 5,
    billing: 'monthly',
    account: 'verified',
  },
  { key: 'hugo', name: 'Hugo Almeida', position: 'defender', rating: 3, billing: 'monthly' },
  { key: 'igor', name: 'Igor Teixeira', position: 'midfielder', rating: 2.5, billing: 'dropIn' },
  {
    key: 'juca',
    name: 'José Carlos',
    nickname: 'Juca',
    position: 'forward',
    rating: 3,
    billing: 'monthly',
  },
  { key: 'lucas', name: 'Lucas Moreira', position: 'midfielder', rating: 3.5, billing: 'monthly' },
  { key: 'matheus', name: 'Matheus Rocha', position: 'defender', rating: 4, billing: 'dropIn' },
  {
    key: 'nando',
    name: 'Fernando Dias',
    nickname: 'Nando',
    position: 'forward',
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
    position: 'forward',
    rating: 3,
    billing: 'dropIn',
    role: 'guest',
    account: 'guest',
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
  { key: 'yuri', name: 'Yuri Lopes', position: 'midfielder', rating: 3.5, billing: 'dropIn' },
  {
    key: 'ze',
    name: 'José Maria',
    nickname: 'Zé',
    position: 'defender',
    rating: 3,
    billing: 'dropIn',
    account: 'guest',
  },
]

function pid(key: string): string {
  return `player-${key}`
}

function toPlayer(person: Person): z.input<typeof Player> {
  return {
    id: pid(person.key),
    name: person.name,
    ...(person.nickname === undefined ? {} : { nickname: person.nickname }),
    position: person.position,
    account:
      person.account === 'guest'
        ? { kind: 'guest' }
        : { kind: 'claimed', identityVerified: person.account === 'verified' },
    ageBand: 'adult',
  }
}

const kits: Kit[] = ['blue', 'orange', 'green']
const teamNames: Record<Kit, string> = {
  blue: 'Azul',
  orange: 'Laranja',
  green: 'Verde',
  yellow: 'Amarelo',
  white: 'Branco',
  black: 'Preto',
}

export function createSeed(now: Date): Seed {
  const nowMs = now.getTime()
  const kickoff = nextKickoff(nowMs)
  const random = createRandom(2026)
  const organizer = pid('leo')

  const venues: SeedInput['venues'] = [
    {
      id: 'venue-aterro',
      name: 'Quadra do Aterro',
      neighborhood: 'Flamengo',
      city: 'Rio de Janeiro',
      courts: [
        { name: 'Society 1', format: 'society' },
        { name: 'Society 2', format: 'society' },
      ],
    },
    {
      id: 'venue-lagoa',
      name: 'Arena Lagoa',
      neighborhood: 'Lagoa',
      city: 'Rio de Janeiro',
      courts: [{ name: 'Quadra coberta', format: 'futsal' }],
    },
  ]

  const groups: SeedInput['groups'] = [
    {
      id: seedIds.group,
      name: 'Pelada de Quinta',
      format: 'society',
      playersPerTeam: 7,
      venueId: 'venue-aterro',
      weekday: 4,
      startTime: '21:00',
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
      format: 'futsal',
      playersPerTeam: 5,
      venueId: 'venue-lagoa',
      weekday: 0,
      startTime: '09:00',
      monthlyFee: 8000,
      dropInFee: 2500,
      entryPolicy: { kind: 'signal', signal: 'phone' },
      createdAt: iso(kickoff - 200 * day),
    },
  ]

  const memberships: SeedInput['memberships'] = [
    ...squad.map((person) => ({
      id: `membership-quinta-${person.key}`,
      groupId: seedIds.group,
      playerId: pid(person.key),
      role: person.role ?? ('member' as const),
      billing: person.billing,
      adminRating: person.rating,
      ...(person.invitedBy === undefined ? {} : { invitedBy: pid(person.invitedBy) }),
      joinedAt: iso(kickoff - (person.role === 'guest' ? 9 : 300) * day),
    })),
    /* The organizer also plays, as a regular member, in another group. */
    {
      id: 'membership-domingo-leo',
      groupId: seedIds.otherGroup,
      playerId: organizer,
      role: 'member' as const,
      billing: 'dropIn' as const,
      adminRating: 3.5,
      joinedAt: iso(kickoff - 90 * day),
    },
    ...outsiders.map((person, index) => ({
      id: `membership-domingo-${person.key}`,
      groupId: seedIds.otherGroup,
      playerId: pid(person.key),
      role: index === 1 ? ('admin' as const) : ('member' as const),
      billing: person.billing,
      adminRating: person.rating,
      joinedAt: iso(kickoff - 150 * day),
    })),
  ]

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
    /* A standing link to the group itself, which asks for a confirmed phone. */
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

  /* Upcoming session: 14 of 16 places taken, two people out. */
  sessions.push({
    id: seedIds.nextSession,
    groupId: seedIds.group,
    venueId: 'venue-aterro',
    startsAt: iso(kickoff),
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

  /* Six finished sessions, each with three rotating teams and five matches. */
  const outfield = squad.filter(
    (person) => person.position !== 'goalkeeper' && person.role !== 'guest',
  )
  for (let week = 1; week <= 6; week++) {
    const sessionId = `session-past-${week}`
    const start = kickoff - week * 7 * day
    sessions.push({
      id: sessionId,
      groupId: seedIds.group,
      venueId: 'venue-aterro',
      startsAt: iso(start),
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

    /* The two goalkeepers play for the first two teams; the third rotates one in. */
    const keepers = ['joao', 'tiago']
    const sessionTeams = kits.map((kit, index) => ({
      id: `team-${week}-${kit}`,
      sessionId,
      name: teamNames[kit],
      kit,
      playerIds: [
        ...shuffled.filter((_, i) => i % kits.length === index).map((person) => pid(person.key)),
        ...keepers.filter((_, i) => i === index).map(pid),
      ],
    }))
    teams.push(...sessionTeams)

    const fixtures: [number, number][] = [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 0],
      [2, 0],
    ]
    fixtures.forEach(([homeIndex, awayIndex], matchIndex) => {
      const home = sessionTeams[homeIndex]
      const away = sessionTeams[awayIndex]
      if (!home || !away) return
      const matchId = `match-${week}-${matchIndex + 1}`
      const matchStart = start + matchIndex * 12 * minute
      matches.push({
        id: matchId,
        context: { kind: 'session', sessionId },
        homeTeamId: home.id,
        awayTeamId: away.id,
        status: 'finished',
        startedAt: iso(matchStart),
        endedAt: iso(matchStart + 10 * minute),
      })
      const goals = 1 + Math.floor(random() * 4)
      for (let goal = 0; goal < goals; goal++) {
        const scoring = random() < 0.5 ? home : away
        const strikers = scoring.playerIds
        const outfielders = strikers.filter((id) => !keepers.map(pid).includes(id))
        const scorer = outfielders[Math.floor(random() * outfielders.length)]
        const assist = outfielders[Math.floor(random() * outfielders.length)]
        /* Older sessions were logged as results only: no scorers. */
        const detailed = week <= 4 && scorer !== undefined
        matchEvents.push({
          id: `event-${week}-${matchIndex + 1}-${goal + 1}`,
          matchId,
          at: iso(matchStart + (goal + 1) * 2 * minute),
          seq: goal,
          recordedBy: organizer,
          source: 'admin',
          status: 'official',
          type: 'goal',
          teamId: scoring.id,
          ...(detailed ? { scorerId: scorer } : {}),
          ...(detailed && assist !== undefined && assist !== scorer && random() < 0.6
            ? { assistId: assist }
            : {}),
        })
      }
    })

    /* Drop-in players are charged per session; most have paid. */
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
          playerId: pid(person.key),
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

  /* This month's fee for monthly members: three have not paid yet. */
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
    })
    if (!unpaid.has(person.key)) {
      ledger.push({
        id: `payment-month-${person.key}`,
        groupId: seedIds.group,
        playerId: pid(person.key),
        at: iso(nowMs - 8 * day),
        recordedBy: organizer,
        kind: 'payment',
        amount: 12000,
        method: 'pix',
      })
    }
  }

  polls.push({
    id: 'poll-last-best-player',
    sessionId: seedIds.lastSession,
    kind: 'bestPlayer',
    status: 'open',
    votes: [
      { voterId: pid('pedro'), choiceId: pid('gabriel') },
      { voterId: pid('rafa'), choiceId: pid('gabriel') },
      { voterId: pid('caio'), choiceId: pid('marcos') },
      { voterId: pid('bruno'), choiceId: pid('gabriel') },
      { voterId: pid('lucas'), choiceId: pid('pedro') },
    ],
  })

  /* A four-team league: two rounds played, the last one scheduled. */
  const cupTeams: { id: string; name: string; kit: Kit; players: string[] }[] = [
    {
      id: 'cup-catete',
      name: 'Catete FC',
      kit: 'blue',
      players: ['leo', 'pedro', 'bruno', 'hugo'],
    },
    {
      id: 'cup-lapa',
      name: 'Lapa United',
      kit: 'orange',
      players: ['gabriel', 'rafa', 'edu', 'juca'],
    },
    {
      id: 'cup-gloria',
      name: 'Glória EC',
      kit: 'green',
      players: ['marcos', 'caio', 'lucas', 'nando'],
    },
    {
      id: 'cup-aterro',
      name: 'Aterro City',
      kit: 'yellow',
      players: ['felipe', 'matheus', 'diego', 'igor'],
    },
  ]
  const competitions: SeedInput['competitions'] = [
    {
      id: seedIds.competition,
      name: 'Copa do Aterro',
      groupId: seedIds.group,
      venueId: 'venue-aterro',
      format: 'society',
      template: 'league',
      status: 'running',
      points: { win: 3, draw: 1, loss: 0 },
      teams: cupTeams.map((team) => ({
        id: team.id,
        name: team.name,
        kit: team.kit,
        playerIds: team.players.map(pid),
      })),
      entryFee: 20000,
    },
  ]
  const cupRounds = generateRoundRobin(TeamId.array().parse(cupTeams.map((team) => team.id)))
  cupRounds.forEach((pairings, roundIndex) => {
    const played = roundIndex < 2
    const roundStart = played ? nowMs - (2 - roundIndex) * 7 * day : nowMs + 5 * day
    pairings.forEach((pairing, index) => {
      const matchId = `cup-match-${roundIndex + 1}-${index + 1}`
      const scheduledAt = iso(roundStart + index * hour)
      matches.push({
        id: matchId,
        context: { kind: 'competition', competitionId: seedIds.competition, round: roundIndex + 1 },
        homeTeamId: pairing.home,
        awayTeamId: pairing.away,
        status: played ? 'finished' : 'scheduled',
        scheduledAt,
        ...(played
          ? { startedAt: scheduledAt, endedAt: iso(roundStart + index * hour + 40 * minute) }
          : {}),
      })
      if (!played) return
      const goals = 1 + Math.floor(random() * 5)
      for (let goal = 0; goal < goals; goal++) {
        const scoringId = random() < 0.55 ? pairing.home : pairing.away
        const roster = cupTeams.find((team) => team.id === scoringId)?.players ?? []
        const scorer = roster[Math.floor(random() * roster.length)]
        matchEvents.push({
          id: `cup-event-${roundIndex + 1}-${index + 1}-${goal + 1}`,
          matchId,
          at: iso(roundStart + index * hour + (goal + 1) * 6 * minute),
          seq: goal,
          recordedBy: organizer,
          source: 'scorekeeper',
          status: 'official',
          type: 'goal',
          teamId: scoringId,
          ...(scorer === undefined ? {} : { scorerId: pid(scorer) }),
        })
      }
    })
  })

  /* A four-team knockout: one semi-final played, the other still to come. */
  const knockoutTeams: { id: string; name: string; kit: Kit }[] = [
    { id: 'ko-flamengo-beach', name: 'Praia FC', kit: 'blue' },
    { id: 'ko-largo', name: 'Largo do Machado', kit: 'orange' },
    { id: 'ko-outeiro', name: 'Outeiro', kit: 'green' },
    { id: 'ko-santa', name: 'Santa Teresa', kit: 'yellow' },
  ]
  competitions.push({
    id: seedIds.knockout,
    name: 'Mata-mata do Aterro',
    groupId: seedIds.group,
    venueId: 'venue-aterro',
    format: 'society',
    template: 'cup',
    status: 'running',
    points: { win: 3, draw: 1, loss: 0 },
    teams: knockoutTeams.map((team) => ({ ...team, playerIds: [] })),
  })
  /* Seeds 1 and 4 meet in the first semi-final, 2 and 3 in the second. */
  const semis: { slot: number; home: string; away: string; played: boolean }[] = [
    { slot: 0, home: 'ko-flamengo-beach', away: 'ko-santa', played: true },
    { slot: 1, home: 'ko-largo', away: 'ko-outeiro', played: false },
  ]
  for (const semi of semis) {
    const matchId = `ko-match-1-${semi.slot}`
    const start = nowMs - 3 * day
    matches.push({
      id: matchId,
      context: { kind: 'competition', competitionId: seedIds.knockout, round: 1, slot: semi.slot },
      homeTeamId: semi.home,
      awayTeamId: semi.away,
      status: semi.played ? 'finished' : 'scheduled',
      scheduledAt: iso(semi.played ? start : nowMs + 4 * day),
      ...(semi.played ? { startedAt: iso(start), endedAt: iso(start + 40 * minute) } : {}),
    })
    if (!semi.played) continue
    ;[semi.home, semi.home, semi.away].forEach((teamId, goal) => {
      matchEvents.push({
        id: `ko-event-${semi.slot}-${goal}`,
        matchId,
        at: iso(start + (goal + 1) * 9 * minute),
        seq: goal,
        recordedBy: organizer,
        source: 'scorekeeper',
        status: 'official',
        type: 'goal',
        teamId,
      })
    })
  }

  const vouches: SeedInput['vouches'] = [
    {
      id: 'vouch-vini',
      groupId: seedIds.group,
      voucherId: pid('pedro'),
      playerId: pid('vini'),
      at: iso(nowMs - 2 * day),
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
    startsAt: iso(kickoff + 2 * day + 12 * hour),
    capacity: 12,
    courtCost: 18000,
    status: 'scheduled',
  })
  const openCalls: SeedInput['openCalls'] = [
    {
      id: 'call-quinta-linha',
      groupId: seedIds.group,
      sessionId: seedIds.nextSession,
      role: 'outfield',
      spots: 2,
      policy: {
        kind: 'all',
        rules: [
          { kind: 'signal', signal: 'phone' },
          { kind: 'minGames', games: 10 },
        ],
      },
      status: 'open',
      applications: [{ playerId: pid('yuri'), status: 'pending', at: iso(nowMs - 5 * hour) }],
    },
    {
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
      applications: [],
    },
  ]

  const raters = ['pedro', 'rafa', 'caio', 'bruno', 'lucas', 'marcos']
  const peerRatings: SeedInput['peerRatings'] = squad
    .filter((person) => person.role !== 'guest')
    .flatMap((person) =>
      raters
        .filter((rater) => rater !== person.key)
        .map((rater) => ({
          groupId: seedIds.group,
          raterId: pid(rater),
          playerId: pid(person.key),
          value: Math.min(5, Math.max(1, person.rating + (Math.floor(random() * 3) - 1) * 0.5)),
        })),
    )

  return Seed.parse({
    players: [...squad, ...outsiders].map(toPlayer),
    venues,
    groups,
    memberships,
    invites,
    sessions,
    attendances,
    teams,
    matches,
    matchEvents,
    ledger,
    competitions,
    polls,
    vouches,
    openCalls,
    peerRatings,
    overrides: [],
  } satisfies SeedInput)
}

/** For tests and server rendering: a fixed "now" so output never changes. */
export const fixedNow = Instant.parse('2026-11-17T15:00:00.000Z')
