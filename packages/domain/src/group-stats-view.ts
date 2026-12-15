import { z } from 'zod'
import { type Poll } from './community'
import { CompetitionSettings, CompetitionTeam, type Competition } from './competition'
import {
  groupStats,
  type GroupStats,
  type GroupStatsInput,
  type OccasionKey,
  type PlayerDay,
  type PlayerStats,
} from './group-stats'
import { CompetitionId, GroupId, MatchId, PlayerId, SessionId, type Instant } from './ids'
import { CardColour, Match, MatchMinute, MatchSide, type MatchEvent } from './match'
import { playerHistory, type PlayerHistoryDay } from './player-history'
import { Position } from './player'
import { calendarDay } from './schedule'
import { currentTallies, Session, type Attendance, type SessionTally } from './session'
import { type ZonedStatsPeriod } from './stats-period'

/*
 * The statistics of a group over a period, as the statistics screen, the home
 * and a profile read them (`groupStats` by subject): which finished peladas
 * and championship games count, cut by the device's days in its zone, and the
 * answer in a form that travels (lists and records instead of maps and sets).
 * The cut is the one the screens made in the browser (`use-stats.ts`), so the
 * numbers are the same.
 */

/** What a group's history holds that its statistics read, any group's rows mixed in. */
export type StatsHistory = {
  sessions: readonly Session[]
  competitions: readonly Competition[]
  matches: readonly Match[]
  matchEvents: readonly MatchEvent[]
  tallies: readonly SessionTally[]
  attendances: readonly Attendance[]
  polls: readonly Poll[]
}

/** What can be picked in the period, whatever is picked. */
export type StatsOptions = {
  /** Newest first. */
  sessions: readonly { sessionId: SessionId; startsAt: Instant; name?: string | undefined }[]
  /** With a counted game in the period, newest game first. */
  competitions: readonly { competitionId: CompetitionId; name: string }[]
  /** Sunday (0) first. */
  weekdays: readonly number[]
}

export type GroupStatsView = {
  stats: GroupStats
  /** The whole history's players, whatever the period: what a running total counts from. Absent for `players`, or with no period. */
  allTime?: ReadonlyMap<PlayerId, PlayerStats>
  /** Newest first. */
  years: readonly number[]
  /** The asked player's days in what counts, as their games list reads them (`playerHistory`). */
  history?: readonly PlayerHistoryDay[]
  everPlayed: boolean
  /** Only then are championship games worth offering. */
  hasCompetitions: boolean
  options: StatsOptions
}

/** Kick-off, else its time, else its end. */
function playedAt(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt ?? match.endedAt
}

function dayIn(instant: string, zone: string): string {
  return calendarDay(Date.parse(instant), zone)
}

/** The day of the week of a calendar day, Sunday 0: noon UTC is that day everywhere. */
function weekdayOf(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay()
}

/**
 * The statistics of a group for a period and a pick of peladas, championships
 * and days of the week. A pelada counts by the day it starts, a championship
 * game by the day it is played; a championship with games in the period counts
 * with those games alone.
 */
export function groupStatsView(
  groupId: string,
  history: StatsHistory,
  period: ZonedStatsPeriod,
  detail: 'full' | 'players',
  playerId?: PlayerId,
): GroupStatsView {
  const { zone } = period
  function within(instant: string): boolean {
    const day = dayIn(instant, zone)
    return (
      (period.from === undefined || day >= period.from) &&
      (period.to === undefined || day <= period.to)
    )
  }
  const bounded = period.from !== undefined || period.to !== undefined
  const pickedDays = new Set(period.weekdays ?? [])
  function onWeekday(instant: string): boolean {
    return pickedDays.size === 0 || pickedDays.has(weekdayOf(dayIn(instant, zone)))
  }
  const pickedSessions =
    period.sessionIds === undefined ? undefined : new Set<string>(period.sessionIds)
  const pickedCompetitions =
    period.competitionIds === undefined ? undefined : new Set<string>(period.competitionIds)

  const finished = history.sessions.filter(
    (session) => session.groupId === groupId && session.status === 'finished',
  )
  const finishedIds = new Set<string>(finished.map((session) => session.id))
  const competitions = history.competitions.filter((competition) => competition.groupId === groupId)
  const competitionIds = new Set<string>(competitions.map((competition) => competition.id))
  const sessionMatches = history.matches.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'session' &&
      finishedIds.has(match.context.sessionId),
  )
  const cupMatches = history.matches.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'competition' &&
      competitionIds.has(match.context.competitionId),
  )
  const allMatches = [...sessionMatches, ...cupMatches]
  const matchIds = new Set<string>(allMatches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of history.matchEvents) {
    if (!matchIds.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId)
    if (list) list.push(event)
    else eventsByMatch.set(event.matchId, [event])
  }
  const tallies = currentTallies(history.tallies.filter((row) => finishedIds.has(row.sessionId)))
  const attendances = history.attendances.filter((row) => finishedIds.has(row.sessionId))
  const polls = history.polls.filter((row) => finishedIds.has(row.sessionId))

  /* Every pick below reads these, so the lists and the numbers agree. */
  const chosenSessions = finished.filter(
    (session) =>
      (pickedSessions === undefined || pickedSessions.has(session.id)) &&
      onWeekday(session.startsAt),
  )
  const chosenCompetitions = competitions.filter(
    (competition) => pickedCompetitions === undefined || pickedCompetitions.has(competition.id),
  )
  /** A championship game counts on its day of the week; one with no date only with every day. */
  function onDay(match: Match): boolean {
    if (match.context.kind === 'session') return true
    const at = playedAt(match)
    return at === undefined ? pickedDays.size === 0 : onWeekday(at)
  }
  const chosenMatches = allMatches.filter(onDay)

  function yearOf(instant: string): number {
    return Number(dayIn(instant, zone).slice(0, 4))
  }
  const years = [
    ...new Set([
      ...chosenSessions.map((session) => yearOf(session.startsAt)),
      ...(chosenCompetitions.length === 0
        ? []
        : cupMatches.flatMap((match) => {
            if (match.context.kind !== 'competition') return []
            if (
              pickedCompetitions !== undefined &&
              !pickedCompetitions.has(match.context.competitionId)
            )
              return []
            const at = playedAt(match)
            return at !== undefined && onDay(match) ? [yearOf(at)] : []
          })),
    ]),
  ].sort((a, b) => b - a)

  const inPeriod = finished
    .filter((session) => within(session.startsAt))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt) || a.id.localeCompare(b.id))
  const days = new Set<number>(inPeriod.map((session) => weekdayOf(dayIn(session.startsAt, zone))))
  const latest = new Map<string, string>()
  for (const match of cupMatches) {
    if (match.context.kind !== 'competition') continue
    const at = playedAt(match)
    if (at === undefined || (bounded && !within(at))) continue
    days.add(weekdayOf(dayIn(at, zone)))
    const known = latest.get(match.context.competitionId)
    if (known === undefined || at > known) latest.set(match.context.competitionId, at)
  }
  const options: StatsOptions = {
    sessions: inPeriod.map((session) => ({
      sessionId: session.id,
      startsAt: session.startsAt,
      ...(session.name === undefined ? {} : { name: session.name }),
    })),
    competitions: competitions
      .filter((competition) => latest.has(competition.id))
      .sort(
        (a, b) =>
          (latest.get(b.id) ?? '').localeCompare(latest.get(a.id) ?? '') ||
          a.id.localeCompare(b.id),
      )
      .map((competition) => ({ competitionId: competition.id, name: competition.name })),
    weekdays: [...days].sort((a, b) => a - b),
  }

  /* A period cuts a championship by the date of each game, not as a whole. */
  const input: GroupStatsInput = {
    sessions: chosenSessions.filter((session) => within(session.startsAt)),
    competitions: chosenCompetitions,
    matches: chosenMatches.filter((match) => {
      if (match.context.kind === 'session') return true
      const at = playedAt(match)
      return !bounded || (at !== undefined && within(at))
    }),
    eventsByMatch,
    tallies,
    attendances,
    polls,
    detail,
  }
  const stats = groupStats(input)
  /* Nobody reading players' rows reads a running total: skip the second pass. */
  const allTime =
    !bounded || detail === 'players'
      ? undefined
      : groupStats({
          ...input,
          sessions: chosenSessions,
          matches: chosenMatches,
          /* No pairs, trios or rivalries, the costly part. */
          detail: 'players',
        }).players
  return {
    stats,
    ...(allTime === undefined ? {} : { allTime }),
    ...(playerId === undefined
      ? {}
      : { history: playerHistory(input, stats.players.get(playerId)) }),
    years,
    everPlayed: finished.length > 0 || cupMatches.length > 0,
    hasCompetitions: cupMatches.length > 0,
    options,
  }
}

/* ------------------------------ As it travels ------------------------------ */

const count = z.number().int().nonnegative()
const amount = z.number()

const Occasion = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({
    kind: z.literal('competition'),
    competitionId: CompetitionId,
    day: z.string().nullable(),
  }),
])

const OccasionKeyAnswer = z.union([
  z.templateLiteral(['s:', z.string()]),
  z.templateLiteral(['c:', z.string()]),
])

const PlayerDayAnswer = z.object({
  games: count,
  won: count,
  drawn: count,
  lost: count,
  goals: count,
  goalsInGames: count,
  assists: count,
  minutes: amount,
  timedGames: count,
})

/** One player's numbers as they travel. */
export const PlayerStatsAnswer = z.object({
  playerId: PlayerId,
  days: count,
  games: count,
  won: count,
  drawn: count,
  lost: count,
  points: count,
  goals: count,
  goalsInGames: count,
  assists: count,
  goalsFor: count,
  goalsAgainst: count,
  cleanGames: count,
  keeperGames: count,
  cleanSheets: count,
  conceded: count,
  yellow: count,
  red: count,
  crowns: count,
  bestGoals: count,
  bestRun: count,
  currentRun: count,
  hatTricks: count,
  sessions: count,
  competitions: count,
  minutes: amount,
  timedGames: count,
  goalsTimed: count,
  assistsTimed: count,
  goalsAgainstTimed: count,
  bestDay: z.object({ occasion: Occasion, goals: count }).optional(),
  form: z.array(z.enum(['won', 'drawn', 'lost'])),
  /** Oldest first, as the occasions were counted. */
  occasions: z.array(OccasionKeyAnswer),
  byOccasion: z.record(OccasionKeyAnswer, PlayerDayAnswer),
})

const TeamLabel = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('name'), name: z.string() }),
  z.object({ kind: z.literal('ordinal'), ordinal: z.number().int() }),
  z.object({ kind: z.literal('none') }),
])

const MatchMoment = z.object({
  matchId: MatchId,
  occasion: Occasion,
  match: Match,
  home: count,
  away: count,
})

const Side = z.enum(['home', 'away'])

const ComboAnswer = z.object({
  players: z.array(PlayerId),
  games: count,
  won: count,
  drawn: count,
  lost: count,
  points: count,
})

const nullableCount = count.nullable()

/** `GroupStats` as it travels: lists and records where it holds maps and sets. */
export const GroupStatsAnswer = z.object({
  totals: z.object({
    days: count,
    sessions: count,
    matches: count,
    lineupMatches: count,
    goals: count,
    goalsInMatches: count,
    assists: count,
    yellow: count,
    red: count,
    draws: count,
    minutes: amount,
    timedMatches: count,
    hatTricks: count,
    players: count,
    averagePlayers: z.number().nullable(),
  }),
  days: z.array(
    z.object({
      occasion: Occasion,
      startsAt: z.string().nullable(),
      session: Session.optional(),
      /** A championship's day: its own clock (`competitionTimeZone`). Absent from an API before it. */
      timeZone: z.string().optional(),
      matches: nullableCount,
      goals: nullableCount,
      assists: nullableCount,
      hatTricks: nullableCount,
      newPlayers: count,
      draws: count,
      players: nullableCount,
      minutes: amount,
      timedMatches: count,
      detail: z.enum(['none', 'total', 'scorers', 'matches', 'full']),
    }),
  ),
  players: z.array(PlayerStatsAnswer),
  combos: z.object({ 2: z.array(ComboAnswer), 3: z.array(ComboAnswer), 4: z.array(ComboAnswer) }),
  rivalries: z.array(
    z.object({
      players: z.tuple([PlayerId, PlayerId]),
      games: count,
      won: count,
      drawn: count,
      lost: count,
    }),
  ),
  assistLinks: z.array(z.object({ assistId: PlayerId, scorerId: PlayerId, goals: count })),
  records: z.object({
    biggestWin: MatchMoment.optional(),
    mostGoalsMatch: MatchMoment.optional(),
    mostGoalsDay: z.object({ occasion: Occasion, goals: count }).optional(),
    bestDay: z.object({ playerId: PlayerId, occasion: Occasion, goals: count }).optional(),
    bestMatch: MatchMoment.extend({ playerId: PlayerId, goals: count }).optional(),
    biggestComeback: MatchMoment.extend({ winner: Side, deficit: count }).optional(),
    longestStay: z.object({ sessionId: SessionId, team: TeamLabel, wins: count }).optional(),
    longestUnbeaten: z
      .object({ sessionId: SessionId, team: TeamLabel, games: count, won: count, drawn: count })
      .optional(),
    fastestGoal: MatchMoment.extend({
      minute: MatchMinute,
      side: Side,
      scorerId: PlayerId.optional(),
    }).optional(),
  }),
})
export type GroupStatsAnswer = z.infer<typeof GroupStatsAnswer>

function playerAnswer(row: PlayerStats): z.infer<typeof PlayerStatsAnswer> {
  const { occasions, byOccasion, bestDay, ...rest } = row
  return {
    ...rest,
    form: [...rest.form],
    bestDay,
    occasions: [...occasions],
    byOccasion: Object.fromEntries(byOccasion),
  }
}

/** Players in the order of their ids, so one history always answers in one order. */
export function playersAnswer(
  players: ReadonlyMap<PlayerId, PlayerStats>,
): z.infer<typeof PlayerStatsAnswer>[] {
  return [...players.values()]
    .sort((a, b) => a.playerId.localeCompare(b.playerId))
    .map(playerAnswer)
}

/** `GroupStats` as it travels (`GroupStatsAnswer`). */
export function groupStatsAnswer(stats: GroupStats): GroupStatsAnswer {
  return {
    totals: stats.totals,
    days: stats.days.map((day) => day),
    players: playersAnswer(stats.players),
    combos: {
      2: stats.combos[2].map((combo) => ({ ...combo, players: [...combo.players] })),
      3: stats.combos[3].map((combo) => ({ ...combo, players: [...combo.players] })),
      4: stats.combos[4].map((combo) => ({ ...combo, players: [...combo.players] })),
    },
    rivalries: stats.rivalries.map((rivalry) => ({ ...rivalry, players: [...rivalry.players] })),
    assistLinks: [...stats.assistLinks],
    records: stats.records,
  }
}

/** A record's entries with its keys' own type (`Object.entries` widens them to string). */
function entriesOf<Key extends string, Value>(record: Partial<Record<Key, Value>>): [Key, Value][] {
  const out: [Key, Value][] = []
  for (const key in record) {
    const value = record[key]
    if (value !== undefined) out.push([key, value])
  }
  return out
}

function playerFrom(row: z.infer<typeof PlayerStatsAnswer>): PlayerStats {
  const { occasions, byOccasion, bestDay, ...rest } = row
  return {
    ...rest,
    bestDay,
    occasions: new Set<OccasionKey>(occasions),
    byOccasion: new Map<OccasionKey, PlayerDay>(entriesOf(byOccasion)),
  }
}

/** The players' rows as the screens read them, from the answer. */
export function playersFrom(
  rows: readonly z.infer<typeof PlayerStatsAnswer>[],
): Map<PlayerId, PlayerStats> {
  return new Map(rows.map((row) => [row.playerId, playerFrom(row)]))
}

function recordsFrom(records: GroupStatsAnswer['records']): GroupStats['records'] {
  const fastest = records.fastestGoal
  return {
    biggestWin: records.biggestWin,
    mostGoalsMatch: records.mostGoalsMatch,
    mostGoalsDay: records.mostGoalsDay,
    bestDay: records.bestDay,
    bestMatch: records.bestMatch,
    biggestComeback: records.biggestComeback,
    longestStay: records.longestStay,
    longestUnbeaten: records.longestUnbeaten,
    fastestGoal: fastest === undefined ? undefined : { ...fastest, scorerId: fastest.scorerId },
  }
}

/** `GroupStats` as the screens read it, from the answer. */
export function groupStatsFrom(answer: GroupStatsAnswer): GroupStats {
  return {
    ...answer,
    days: answer.days.map((day) => ({ ...day, session: day.session, timeZone: day.timeZone })),
    players: playersFrom(answer.players),
    rivalries: answer.rivalries,
    records: recordsFrom(answer.records),
  }
}

/** One match of a player's day, as their games list reads it. */
const PlayerMatchAnswer = z.object({
  match: Match,
  teams: z.object({
    home: MatchSide.pick({ name: true, ordinal: true, colours: true, avatar: true }).optional(),
    away: MatchSide.pick({ name: true, ordinal: true, colours: true, avatar: true }).optional(),
  }),
  score: z.object({ home: count, away: count }),
  side: Side.optional(),
  result: z.enum(['won', 'drawn', 'lost']).nullable(),
  goals: count,
  assists: count,
  ownGoals: count,
  cards: z.record(CardColour, count),
  minutes: amount.optional(),
  keeper: z.boolean(),
  /** Where the lineup had them start; absent from an API before it. */
  position: Position.optional(),
})

/** One day of a player's in the group (`playerHistory`), as it travels. */
export const PlayerHistoryDayAnswer = z.object({
  key: OccasionKeyAnswer,
  occasion: Occasion,
  startsAt: z.string().nullable(),
  session: Session.optional(),
  competition: z
    .object({
      id: CompetitionId,
      name: z.string(),
      groupId: GroupId.optional(),
      timeZone: CompetitionSettings.shape.timeZone,
      teams: z.array(CompetitionTeam),
    })
    .optional(),
  totals: PlayerDayAnswer,
  matches: z.array(PlayerMatchAnswer),
  dayMatches: count,
})
export type PlayerHistoryDayAnswer = z.infer<typeof PlayerHistoryDayAnswer>
