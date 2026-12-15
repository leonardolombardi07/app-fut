import { championshipOf } from './championship'
import { pollWinner, type Poll } from './community'
import { type Competition, type Ruling, type ScorerRow } from './competition'
import { type CompetitionId, type MatchId, type PlayerId, type TeamId } from './ids'
import { scoringEvents, type Match, type MatchEvent } from './match'
import {
  currentTallies,
  fillOf,
  rosterOf,
  type Attendance,
  type Session,
  type SessionTally,
} from './session'
import { summarizeDay, type DayDetail } from './stats'

/*
 * What the group's home and its lists say about its days and championships
 * (data-loading.md section 15, `groupFacts`). Nothing here reads the clock:
 * which day is today, what is still to come and in which order the home
 * shows them is the device's (`recent.ts`), over these facts. A day still
 * open is not here: its own subject gives its facts on the screen.
 */

export type DayFacts = {
  session: Session
  /** Confirmed and not marked absent: who played. */
  players: PlayerId[]
  /** Confirmed places, booked ones included. */
  confirmed: number
  matches: number
  goals: number
  scorers: ScorerRow[]
  detail: DayDetail
  /** The clear winner of the day's closed best-player poll. */
  mvp: PlayerId | undefined
}

export type ChampionshipFacts = {
  competitionId: CompetitionId
  /** Games the format has now: not discarded and not set aside. */
  games: number
  /** Of those, the ones with a result. */
  played: number
  live: boolean
  /** The first and the last day with a game, played or on the schedule. */
  span: { from: string; to: string } | undefined
  /** The last game played. */
  last: string | undefined
  /** Every game on the schedule with a date, earliest first: the device picks the next. */
  scheduled: string[]
  /**
   * When each game still owed a result was planned (on the schedule or under
   * way, not postponed), earliest first: the device tells which are late.
   */
  awaiting: string[]
  /** Goals of the games played or under way; absent when none is. */
  goals: number | undefined
  /** Once decided. */
  champion: TeamId | undefined
}

export type GroupFactsInput = {
  sessions: readonly Session[]
  attendances: readonly Attendance[]
  matches: readonly Match[]
  matchEvents: readonly MatchEvent[]
  tallies: readonly SessionTally[]
  /** Closed ones count: a poll still open is the day's, not its history's. */
  polls: readonly Poll[]
  competitions: readonly Competition[]
  rulings: readonly Ruling[]
}

/** Where a page of days starts: after the day with this start and id, as a history page's cursor. */
export type DaysCursor = { at: string; key: string }

/** The days a page holds: newest first, by start, then id. */
function afterCursor(session: Session, before: DaysCursor | undefined): boolean {
  if (before === undefined) return true
  return session.startsAt < before.at || (session.startsAt === before.at && session.id > before.key)
}

/**
 * The latest `limit` finished days, newest first, after `before` when given,
 * and whether more are older (`more`); every championship of the group on
 * the first page only (`before` absent), none on the next.
 */
export function groupFactsOf(
  groupId: string,
  page: { limit: number; before?: DaysCursor | undefined },
  input: GroupFactsInput,
): { days: DayFacts[]; more: boolean; championships: ChampionshipFacts[] } {
  const older = input.sessions
    .filter(
      (session) =>
        session.groupId === groupId &&
        session.status === 'finished' &&
        afterCursor(session, page.before),
    )
    .sort((a, b) => compare(b.startsAt, a.startsAt) || compare(a.id, b.id))
  const days = older.slice(0, page.limit)
  const dayIds = new Set<string>(days.map((session) => session.id))
  const competitions = input.competitions
    .filter((competition) => page.before === undefined && competition.groupId === groupId)
    .sort((a, b) => compare(a.id, b.id))
  const competitionIds = new Set<string>(competitions.map((competition) => competition.id))
  const matches = input.matches.filter((match) =>
    match.context.kind === 'session'
      ? dayIds.has(match.context.sessionId)
      : competitionIds.has(match.context.competitionId),
  )
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  const matchIds = new Set<MatchId>(matches.map((match) => match.id))
  for (const event of input.matchEvents) {
    if (!matchIds.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId)
    if (list) list.push(event)
    else eventsByMatch.set(event.matchId, [event])
  }
  const tallies = currentTallies(input.tallies.filter((tally) => dayIds.has(tally.sessionId)))
  const mvps = new Map<string, PlayerId>()
  for (const poll of input.polls) {
    if (poll.kind !== 'bestPlayer' || !dayIds.has(poll.sessionId)) continue
    const winner = pollWinner(poll)
    if (winner !== null) mvps.set(poll.sessionId, winner)
  }

  return {
    days: days.map((session) => {
      const roster = rosterOf(
        session.capacity,
        input.attendances.filter((attendance) => attendance.sessionId === session.id),
      )
      const day = summarizeDay(
        matches.filter(
          (match) => match.context.kind === 'session' && match.context.sessionId === session.id,
        ),
        eventsByMatch,
        tallies.get(session.id),
      )
      return {
        session,
        players: roster.confirmed
          .filter((attendance) => attendance.present !== false)
          .map((attendance) => attendance.playerId),
        confirmed: roster.confirmed.length,
        booked: fillOf(roster).booked,
        matches: day.matches,
        goals: day.goals,
        scorers: day.scorers,
        detail: day.detail,
        mvp: mvps.get(session.id),
      }
    }),
    more: older.length > days.length,
    championships: competitions.map((competition) =>
      championshipFacts(competition, matches, eventsByMatch, input.rulings),
    ),
  }
}

/** A game on the card: discarded and shelved games are not on the schedule. */
function counts(match: Match, competitionId: string): boolean {
  return (
    match.status !== 'discarded' &&
    match.context.kind === 'competition' &&
    match.context.competitionId === competitionId &&
    match.context.shelved === undefined
  )
}

function championshipFacts(
  competition: Competition,
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  rulings: readonly Ruling[],
): ChampionshipFacts {
  const games = matches.filter((match) => counts(match, competition.id))
  let played = 0
  let live = false
  let from: string | undefined
  let to: string | undefined
  let last: string | undefined
  let goals: number | undefined
  const scheduled: string[] = []
  const awaiting: string[] = []
  for (const game of games) {
    if (game.status === 'finished') played += 1
    if (game.status === 'live') live = true
    if (game.status === 'finished' || game.status === 'live') {
      goals = (goals ?? 0) + scoringEvents(eventsByMatch.get(game.id) ?? []).length
    }
    /* When a game is or was: when it started, else when it is planned. */
    const date = game.startedAt ?? game.scheduledAt
    if (date !== undefined) {
      if (from === undefined || date < from) from = date
      if (to === undefined || date > to) to = date
    }
    const ended = game.status === 'finished' ? (date ?? game.endedAt) : undefined
    if (ended !== undefined && (last === undefined || ended > last)) last = ended
    if (game.status === 'scheduled' && game.scheduledAt !== undefined) {
      scheduled.push(game.scheduledAt)
    }
    if (
      (game.status === 'scheduled' || game.status === 'live') &&
      game.scheduledAt !== undefined &&
      game.context.kind === 'competition' &&
      game.context.postponed === undefined
    ) {
      awaiting.push(game.scheduledAt)
    }
  }
  const champion =
    competition.status === 'finished'
      ? championshipOf(
          competition,
          matches.filter(
            (match) =>
              match.context.kind === 'competition' &&
              match.context.competitionId === competition.id,
          ),
          eventsByMatch,
          rulings.filter((ruling) => ruling.competitionId === competition.id),
        ).champion
      : undefined
  return {
    competitionId: competition.id,
    games: games.length,
    played,
    live,
    span: from === undefined || to === undefined ? undefined : { from, to },
    last,
    scheduled: scheduled.sort(),
    awaiting: awaiting.sort(),
    goals,
    champion,
  }
}

function compare(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0
}
