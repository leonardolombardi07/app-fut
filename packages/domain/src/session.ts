import { z } from 'zod'
import {
  AttendanceId,
  CourtId,
  GroupId,
  Instant,
  MediaFileId,
  OpenCallId,
  PlayerId,
  SessionId,
  TallyId,
  TeamId,
  VenueId,
} from './ids'
import { Slug } from './address'
import { Lineup, Shape, TeamSize, maxShapes, type Spot } from './lineup'
import { Markdown } from './markdown'
import { VenueUses } from './place'
import { Centavos } from './money'
import { RotationRules } from './rotation-rules'

/** How long a match is meant to last. `null` is no time limit. */
export const MatchLength = z.number().int().min(1).max(180).nullable()
export type MatchLength = z.infer<typeof MatchLength>

/** What a group calls one day, e.g. "Final do ano". Most days have none. */
export const SessionName = z.string().trim().min(1).max(60)
export type SessionName = z.infer<typeof SessionName>

/** The longest a day can last, scheduled or played: past it, a date was typed wrong. */
export const maxSessionHours = 24

/** How long a day lasts, in minutes: at least one, at most `maxSessionHours`. */
export const SessionMinutes = z
  .number()
  .int()
  .min(1)
  .max(maxSessionHours * 60)
export type SessionMinutes = z.infer<typeof SessionMinutes>

/** One match day: a pool of players, many teams formed and re-formed, many matches. */
export const Session = z.object({
  id: SessionId,
  groupId: GroupId,
  /** Absent: the day is known by its date. */
  name: SessionName.optional(),
  /** Its own address, `/p/{slug}`, beside `/p/{id}` (`setSessionAddress`). Absent: the id alone. */
  slug: Slug.optional(),
  /** Addresses it had: still its own, each leading to it (`formerSlugs` in `address.ts`). */
  formerSlugs: z.array(Slug).optional(),
  /** How the day went, or what to know before it, in the organizers' words (section 23). */
  description: Markdown.optional(),
  /** The default venue and court: every match is here unless it says otherwise (section 18, "Places"). */
  venueId: VenueId,
  courtId: CourtId.optional(),
  /** More venues and courts the day uses, for matches played elsewhere. Absent: only the default. */
  places: VenueUses.optional(),
  /**
   * A day is a start and a duration (architecture.md 18, "When a day is played"): one pair, the
   * organizers' word on when it is, edited before or after it is played. Nothing stamps it.
   */
  startsAt: Instant,
  /** How long the day lasts. Absent: not said (rows from before it was asked). */
  durationMinutes: SessionMinutes.optional(),
  /**
   * The previous release's four times, known so a row of that shape still parses and that
   * release's `setSessionTimes` still compares: nothing writes them and the row upgrade
   * `20261211_session_duration` folds them into the pair. Removed once no release before it is
   * served (docs/backend.md, rule 2: stop writing, then stop knowing).
   * @deprecated Remove after 2027-01-13: builds before the release of 2026-12-14 send them.
   */
  endsAt: Instant.optional(),
  /** @deprecated Remove after 2027-01-13: as `endsAt`. */
  startedAt: Instant.optional(),
  /** @deprecated Remove after 2027-01-13: as `endsAt`. */
  endedAt: Instant.optional(),
  /**
   * A default for this day's teams and matches: copied from the court when the day is scheduled,
   * editable after; any one team may play with more or fewer. The format is never stored: it is
   * the court's (`sessionPlay`; architecture.md 18, "Defaults").
   */
  playersPerTeam: TeamSize,
  matchMinutes: MatchLength,
  /**
   * This day's own rules for its next match. Absent: the day follows its
   * group, so they are never copied in when it is scheduled. Read only
   * through `rotationRulesOf`.
   */
  rotation: RotationRules.optional(),
  /** Confirmed places. Answers beyond it wait in line. Absent: no limit, nobody waits. */
  capacity: z.number().int().positive().optional(),
  courtCost: Centavos,
  status: z.enum(['scheduled', 'live', 'finished', 'cancelled']),
})
export type Session = z.infer<typeof Session>

/**
 * The previous release's times of a day, as `setSessionTimes` compares and
 * sets them: kept for that release's web app only (version skew). The day
 * itself is `SessionTiming`. `null` is not known.
 */
export const SessionTimes = z
  .object({
    startsAt: Instant,
    endsAt: Instant.nullable(),
    startedAt: Instant.nullable(),
    endedAt: Instant.nullable(),
  })
  .superRefine((times, context) => {
    const problem = sessionTimesProblem(times)
    if (problem !== undefined) context.addIssue({ code: 'custom', message: problem })
  })
export type SessionTimes = z.infer<typeof SessionTimes>

/**
 * When a day is: its start and how long it lasts, as one value, so
 * `setSessionTiming` compares and sets both together. `null`: not said.
 */
export const SessionTiming = z.object({
  startsAt: Instant,
  durationMinutes: SessionMinutes.nullable(),
})
export type SessionTiming = z.infer<typeof SessionTiming>

/** A day's start and duration as the value `setSessionTiming` compares and sets. */
export function sessionTimingOf(
  session: Pick<Session, 'startsAt' | 'durationMinutes'>,
): SessionTiming {
  return { startsAt: session.startsAt, durationMinutes: session.durationMinutes ?? null }
}

/** When a day ends, derived from its start and duration. Absent: its duration is not said. */
export function sessionEndOf(
  session: Pick<Session, 'startsAt' | 'durationMinutes'>,
): Instant | undefined {
  if (session.durationMinutes === undefined) return undefined
  return Instant.parse(
    new Date(Date.parse(session.startsAt) + session.durationMinutes * 60_000).toISOString(),
  )
}

/**
 * The whole minutes from one moment to another, when that is a duration a
 * day may have: what the previous release's start-and-end pair becomes.
 */
export function minutesBetween(start: string, end: string): SessionMinutes | undefined {
  const parsed = SessionMinutes.safeParse(
    Math.round((Date.parse(end) - Date.parse(start)) / 60_000),
  )
  return parsed.success ? parsed.data : undefined
}

/**
 * The previous release's four times read as the one pair: the real start
 * when it was recorded, else the planned one, and the length of that same
 * pair (the owner, 2026-12-11). Used by the row upgrade and by that
 * release's `setSessionTimes`.
 */
export function timingOfTimes(times: SessionTimes): SessionTiming {
  if (times.startedAt !== null) {
    return {
      startsAt: times.startedAt,
      durationMinutes:
        times.endedAt === null ? null : (minutesBetween(times.startedAt, times.endedAt) ?? null),
    }
  }
  return {
    startsAt: times.startsAt,
    durationMinutes:
      times.endsAt === null ? null : (minutesBetween(times.startsAt, times.endsAt) ?? null),
  }
}

/** What is wrong with a day's times, if anything: an end before its start, or a day too long. */
function sessionTimesProblem(times: {
  startsAt: string
  endsAt: string | null
  startedAt: string | null
  endedAt: string | null
}): 'endBeforeStart' | 'tooLong' | 'endWithoutStart' | undefined {
  const spans: [string, string | null][] = [
    [times.startsAt, times.endsAt],
    [times.startedAt ?? times.startsAt, times.endedAt],
  ]
  if (times.endedAt !== null && times.startedAt === null) return 'endWithoutStart'
  for (const [start, end] of spans) {
    if (end === null) continue
    const length = Date.parse(end) - Date.parse(start)
    if (length <= 0) return 'endBeforeStart'
    if (length > maxSessionHours * 3_600_000) return 'tooLong'
  }
  return undefined
}

/** A day's times as the value `setSessionTimes` compares and sets. */
export function sessionTimesOf(session: Session): SessionTimes {
  return {
    startsAt: session.startsAt,
    endsAt: session.endsAt ?? null,
    startedAt: session.startedAt ?? null,
    endedAt: session.endedAt ?? null,
  }
}

/**
 * A player's answer for a session. Whether an "in" is confirmed or waitlisted is
 * NOT stored: it is derived from the order of answers and the capacity, so a
 * dropout promotes the next in line without any update to other rows.
 */
export const Attendance = z.object({
  id: AttendanceId,
  sessionId: SessionId,
  playerId: PlayerId,
  answer: z.enum(['in', 'out']),
  answeredAt: Instant,
  /** Marked by the admin on session day. `null` until the pass is done. */
  present: z.boolean().nullable(),
  /**
   * The call this place was promised through, once the organizer said yes: a
   * hired goalkeeper, a player from the network. A booked place is outside the
   * waiting line: it neither waits nor pushes anyone out. Answering "out"
   * gives it up.
   */
  booked: OpenCallId.optional(),
})
export type Attendance = z.infer<typeof Attendance>

export type Roster = {
  confirmed: Attendance[]
  waitlist: Attendance[]
  out: Attendance[]
}

/**
 * Derive the roster of one session: first come, first confirmed. Without a
 * capacity every "in" is confirmed and nobody waits.
 */
export function rosterOf(capacity: number | undefined, attendances: readonly Attendance[]): Roster {
  const queue = attendances
    .filter((attendance) => attendance.answer === 'in')
    .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
  /* Booked places were promised by the organizer: on top of the capacity, never in line. */
  const line = queue.filter((attendance) => attendance.booked === undefined)
  const booked = new Set(queue.filter((attendance) => attendance.booked !== undefined))
  const places = capacity ?? line.length
  const confirmed = new Set([...booked, ...line.slice(0, places)])
  return {
    confirmed: queue.filter((attendance) => confirmed.has(attendance)),
    waitlist: line.slice(places),
    out: attendances.filter((attendance) => attendance.answer === 'out'),
  }
}

/**
 * How the confirmed fill the capacity: `taken` places of it, plus `booked`
 * ones promised through a call on top of it, which take none. A day of 16
 * with a booked player reads 16 of 16 and one more, never 17 of 16, and a
 * place is still open at 15 of 16 and one booked.
 */
export function fillOf(roster: Roster): { taken: number; booked: number } {
  const booked = roster.confirmed.filter((attendance) => attendance.booked !== undefined).length
  return { taken: roster.confirmed.length - booked, booked }
}

export type RosterPlace =
  | { status: 'confirmed' }
  | { status: 'waitlisted'; position: number }
  | { status: 'out' }
  | { status: 'unanswered' }

export function placeOf(roster: Roster, playerId: PlayerId): RosterPlace {
  if (roster.confirmed.some((a) => a.playerId === playerId)) return { status: 'confirmed' }
  const position = roster.waitlist.findIndex((a) => a.playerId === playerId)
  if (position >= 0) return { status: 'waitlisted', position: position + 1 }
  if (roster.out.some((a) => a.playerId === playerId)) return { status: 'out' }
  return { status: 'unanswered' }
}

/** A colour someone picked for a team, as `#rrggbb` in lower case. */
export const TeamColour = z
  .string()
  .regex(/^#[0-9a-f]{6}$/, 'A colour is #rrggbb')
  .brand<'TeamColour'>()
export type TeamColour = z.infer<typeof TeamColour>

/**
 * The colours a new team is given, one per team in order, so a board's teams
 * tell apart from the start. Each has a name the screens word (`colour.<name>`),
 * which is also a new team's default name. Only a suggestion: any colour can be
 * picked afterwards, and two teams may wear the same.
 */
export const teamPalette = [
  { name: 'blue', colour: '#1f57e0' },
  { name: 'orange', colour: '#ff6a13' },
  { name: 'green', colour: '#0a7d3c' },
  { name: 'yellow', colour: '#ffd60a' },
  { name: 'white', colour: '#ffffff' },
  { name: 'black', colour: '#1c1c1c' },
  { name: 'red', colour: '#c8101e' },
  { name: 'purple', colour: '#6b2fb5' },
] as const satisfies readonly { name: string; colour: string }[]
export type PaletteName = (typeof teamPalette)[number]['name']

/** The most teams a session or a championship board edits at once. */
export const maxBoardTeams = 16

/**
 * The palette entry a new team takes: the first whose colour no team wears as
 * its first, else the next in turn. Always one.
 */
export function freePaletteEntry(
  teams: readonly { colours?: readonly string[] | undefined }[],
): (typeof teamPalette)[number] {
  const worn = new Set(teams.map((team) => team.colours?.[0]))
  return (
    teamPalette.find((entry) => !worn.has(entry.colour)) ??
    teamPalette[teams.length % teamPalette.length] ??
    teamPalette[0]
  )
}

/** The palette entry's colour. */
export function paletteColour(entry: (typeof teamPalette)[number]): TeamColour {
  return TeamColour.parse(entry.colour)
}

/** The palette entry's colours, as a team stores them. */
export function paletteColours(entry: (typeof teamPalette)[number]): TeamColours {
  return [paletteColour(entry)]
}

/** How many shirts a team may have: its default and two alternatives. */
export const maxTeamColours = 3

/**
 * A team's shirt colours: the first is the one it wears by default, the rest
 * are alternatives for when it meets a team of the same colour. They are never
 * worn together. Never empty: no colours of its own is the field left out.
 */
export const TeamColours = z.array(TeamColour).min(1).max(maxTeamColours)
export type TeamColours = z.infer<typeof TeamColours>

/**
 * The colours a team wears against another: its default shirt, unless that is
 * what the other wears, then its first alternative that is not. With no such
 * alternative it keeps its default: the clash is for people to settle.
 */
export function wornAgainst(
  colours: TeamColours | undefined,
  other: readonly TeamColour[] | undefined,
): TeamColours | undefined {
  const theirs = other?.[0]
  if (colours === undefined || theirs === undefined || colours[0] !== theirs) return colours
  const index = colours.findIndex((colour) => colour !== theirs)
  if (index <= 0) return colours
  return shirtFirst(colours, index)
}

/** The same shirts with the one at `index` as the default, the others in order after it. */
export function shirtFirst(colours: TeamColours, index: number): TeamColours {
  const chosen = colours[index]
  if (chosen === undefined) return colours
  return [chosen, ...colours.filter((_, at) => at !== index)]
}

/** Whether two teams' colours are the same; absent is no colours of its own. */
export function sameColours(
  a: readonly TeamColour[] | undefined,
  b: readonly TeamColour[] | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b
  return a.length === b.length && a.every((colour, index) => colour === b[index])
}

/** The most reforcos one side carries: more and it is another team. */
export const maxReinforcements = 11

/** A team as put on a pitch: who it is and how it lines up. */
export const TeamSheet = z.object({
  id: TeamId,
  /**
   * Absent: the team has no name and is called by its place (`team-label.ts`).
   * Never a stand-in such as "Time 2": blank is no name.
   */
  name: z.string().trim().min(1).max(24).optional(),
  /** Absent: no colours of its own, shown plain. */
  colours: TeamColours.optional(),
  /**
   * A picture for the team: a square the device cropped, kept as one of the
   * group's media files. Absent: its abbreviation on its colours.
   */
  avatar: MediaFileId.optional(),
  lineup: Lineup,
  /**
   * Who in the lineup is a reforco: lending a hand to a team that is not
   * theirs (architecture.md section 18, "Reforcos"). Read through
   * `reinforcementsOf`, which keeps only who is still in the lineup, so a
   * re-mix never strands the mark. Absent: everyone is the team's own.
   */
  reinforcements: z.array(PlayerId).max(maxReinforcements).optional(),
})
export type TeamSheet = z.infer<typeof TeamSheet>

/**
 * The formations a team keeps at one size beside the one in use, and where
 * the lineup's own sits among them (`at`). The lineup is the one in use, so it
 * is never stored twice. Strict, like the per-size shape beside it, so an
 * object half in each is refused rather than read as this one with the rest
 * dropped.
 */
const TeamFormations = z.strictObject({
  /* Empty only to say that the lineup's own, the only one, is not the default. */
  saved: z.array(Shape).max(maxShapes - 1),
  at: z
    .number()
    .int()
    .min(0)
    .max(maxShapes - 1),
  /** No formation is the default: a fresh arrangement keeps the one in use. Absent: the first is. */
  noDefault: z.literal(true).optional(),
})

/** A team size as a key of stored JSON, where keys are text. */
export const TeamSizeKey = z.enum(['2', '3', '4', '5', '6', '7', '8', '9', '10', '11'])
export type TeamSizeKey = z.infer<typeof TeamSizeKey>

/**
 * A team's formations for each size it has played at (C30.1). The entry of a
 * size the lineup is not at keeps every formation, so `saved` may hold all
 * `maxShapes` of them there.
 */
const FormationsBySize = z.partialRecord(
  TeamSizeKey,
  z.object({
    saved: z.array(Shape).max(maxShapes),
    at: z
      .number()
      .int()
      .min(0)
      .max(maxShapes - 1),
    noDefault: z.literal(true).optional(),
  }),
)

/**
 * A team on a board as it is right now (a session's, a championship's, a draft's): its name,
 * colours and whoever is in it. It changes all evening. Matches never read it: each keeps its own
 * lineups.
 */
export const BoardTeam = TeamSheet.extend({
  /** The column's place on the board. */
  order: z.number().int().min(0).max(99),
  /**
   * The order of the cards, for reading only: where someone plays is the
   * lineup's. It never decides who is in the team, and an id of someone who
   * left is ignored.
   */
  cardOrder: z.array(PlayerId).max(99),
  /**
   * The team's other formations (`team-formations.ts`), in one of two shapes.
   * Absent: the lineup's is the only one, and it is the default.
   *
   * - **One size** (`TeamFormations`): those of the lineup's size, written by
   *   every build so far.
   * - **Per size** (`{ bySize }`, C30.1): an entry for each size the team has
   *   played at. The entry of the lineup's size is the one-size shape; the
   *   entry of another size holds all its formations, `at` the one in use when
   *   the team left that size. Read since release A, which carries it through
   *   every edit of a team that has it and never starts it; release B starts it.
   */
  formations: z.union([z.strictObject({ bySize: FormationsBySize }), TeamFormations]).optional(),
})
export type BoardTeam = z.infer<typeof BoardTeam>

export const SessionTeam = BoardTeam.extend({ sessionId: SessionId })
export type SessionTeam = z.infer<typeof SessionTeam>

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function sameFormations(a: BoardTeam['formations'], b: BoardTeam['formations']): boolean {
  if (a === undefined || b === undefined) return a === b
  if ('bySize' in a || 'bySize' in b) {
    if (!('bySize' in a) || !('bySize' in b)) return false
    const sizes = TeamSizeKey.options
    return sizes.every((size) => sameEntry(a.bySize[size], b.bySize[size]))
  }
  return sameEntry(a, b)
}

/** One size's formations, compared shape by shape. */
function sameEntry(
  a: { saved: readonly Shape[]; at: number; noDefault?: true | undefined } | undefined,
  b: { saved: readonly Shape[]; at: number; noDefault?: true | undefined } | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b
  return (
    a.at === b.at &&
    a.noDefault === b.noDefault &&
    a.saved.length === b.saved.length &&
    a.saved.every((shape, index) => sameShape(shape, b.saved[index]))
  )
}

function sameShape(a: Shape, b: Shape | undefined): boolean {
  return b !== undefined && sameList(a.formation, b.formation) && sameSpots(a.spots, b.spots)
}

function sameSpots(a: readonly Spot[] | undefined, b: readonly Spot[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return (
    a.length === b.length &&
    a.every((spot, index) => {
      const other = b.at(index)
      return spot.x === other?.x && spot.y === other.y
    })
  )
}

/** Whether two versions of a team are the same: what compare-and-set compares. */
export function sameBoardTeam(a: BoardTeam | null, b: BoardTeam | null): boolean {
  if (a === null || b === null) return a === b
  return (
    a.id === b.id &&
    a.name === b.name &&
    sameColours(a.colours, b.colours) &&
    a.avatar === b.avatar &&
    a.order === b.order &&
    sameList(a.cardOrder, b.cardOrder) &&
    sameList(a.reinforcements ?? [], b.reinforcements ?? []) &&
    sameFormations(a.formations, b.formations) &&
    sameList(a.lineup.formation, b.lineup.formation) &&
    sameList(a.lineup.slots, b.lineup.slots) &&
    sameList(a.lineup.bench, b.lineup.bench) &&
    sameSpots(a.lineup.spots, b.lineup.spots)
  )
}

/** One team's edit: what it was and what it becomes. `null` is a team that does not exist. */
export const TeamChange = z
  .object({ teamId: TeamId, before: BoardTeam.nullable(), after: BoardTeam.nullable() })
  .refine(
    ({ teamId, before, after }) =>
      (before !== null || after !== null) &&
      (before?.id ?? teamId) === teamId &&
      (after?.id ?? teamId) === teamId,
    'A change is about one team',
  )
export type TeamChange = z.infer<typeof TeamChange>

/** The smallest set of changes between two boards: untouched teams are left out. */
export function teamChanges(
  before: readonly BoardTeam[],
  after: readonly BoardTeam[],
): TeamChange[] {
  const ids = new Set([...before, ...after].map((team) => team.id))
  return [...ids].flatMap((teamId) => {
    const was = before.find((team) => team.id === teamId) ?? null
    const becomes = after.find((team) => team.id === teamId) ?? null
    return sameBoardTeam(was, becomes) ? [] : [{ teamId, before: was, after: becomes }]
  })
}

/** The changes that take a board back. */
export function reverseChanges(changes: readonly TeamChange[]): TeamChange[] {
  return changes.map(({ teamId, before, after }) => ({ teamId, before: after, after: before }))
}

/** What the simplest record of a day says: how many goals and, maybe, whose. */
export const TallyBody = z.object({
  totalGoals: z.number().int().min(0).max(500),
  scorers: z.array(z.object({ playerId: PlayerId, goals: z.number().int().min(1).max(100) })),
})
export type TallyBody = z.infer<typeof TallyBody>

export function tallyProblem(body: TallyBody): string | undefined {
  if (new Set(body.scorers.map((row) => row.playerId)).size !== body.scorers.length) {
    return 'A scorer appears once'
  }
  const named = body.scorers.reduce((sum, row) => sum + row.goals, 0)
  return named > body.totalGoals ? 'Scorers have more goals than the total' : undefined
}

/**
 * The day's goals without matches. Append-only like the match log: an edit is
 * a new tally and the latest stands. It is about the whole day, matches
 * included, so it is never added to what the matches recorded.
 */
export const SessionTally = TallyBody.extend({
  id: TallyId,
  sessionId: SessionId,
  at: Instant,
  seq: z.number().int().nonnegative(),
  recordedBy: PlayerId,
  /** Takes back what was said before: the day has no tally. Not the same as a day of no goals. */
  retracted: z.literal(true).optional(),
})
export type SessionTally = z.infer<typeof SessionTally>

/** The tally that stands for each session. */
export function currentTallies(tallies: readonly SessionTally[]): Map<SessionId, SessionTally> {
  const current = new Map<SessionId, SessionTally>()
  for (const tally of tallies) {
    const best = current.get(tally.sessionId)
    const newer =
      !best ||
      (tally.seq - best.seq || tally.at.localeCompare(best.at) || tally.id.localeCompare(best.id)) >
        0
    if (newer) current.set(tally.sessionId, tally)
  }
  for (const [sessionId, tally] of current) {
    if (tally.retracted === true) current.delete(sessionId)
  }
  return current
}
