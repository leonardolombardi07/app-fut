import {
  careerOutsideInput,
  defaultTimeZone,
  currentTallies,
  groupStats,
  occasionKey,
  squadOf,
  teamRoster,
  type CompetitionId,
  type Group,
  type GroupId,
  type Instant,
  type GroupStats,
  type GroupStatsInput,
  type Match,
  type PlayerId,
  type PlayerStats,
  type SessionId,
  type StatsCompetition,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  now,
  useAllSessions,
  useAttendancesOf,
  useAttendancesOfSessions,
  useCareerOutside,
  useCompetitions,
  useGroups,
  useMatchEvents,
  useMatches,
  useMembershipsOf,
  usePollsOfSessions,
  useTallies,
} from '@/lib/data'
import { type ClosedDays } from '../../-shared/stats/occasion'
import { within, type Period } from '../../-shared/stats/period'

/*
 * The same projection as a group's (`groupStats`). Only their own row is read
 * from it: what a group's numbers say about anyone else stays in that group.
 *
 * Their groups' days come from the lists. The days of groups they are not in
 * (left, or played as a guest or hired goalkeeper) come from the API
 * (`careerOutside`), since with scoped reads the lists hold nothing of those
 * groups; they join the same input as rows of their own alone
 * (`careerOutsideInput`). A day the lists already hold is read from the lists,
 * so with scoped reads off nothing is counted twice and nothing changes.
 */

/** A group of the career: its label, and for one they are not in now, how. */
export type CareerGroup = Pick<Group, 'id' | 'name' | 'icon' | 'colour' | 'avatar'> & {
  /** Absent: they are in it. `left` absent: they played there without being in it. */
  outside?: { left?: { joinedAt: Instant | undefined; leftAt: Instant | undefined } }
}

export type Career = {
  /** What `stats` was computed from, for the games one by one (`playerHistory`). */
  input: GroupStatsInput
  /** Read the person's own row only. */
  stats: GroupStats
  row: PlayerStats | undefined
  /** The groups they have a day in, whatever the period: most days first. */
  groups: readonly CareerGroup[]
  /** Every group the career names, by id: theirs, and those they are not in now. */
  groupById: ReadonlyMap<GroupId, CareerGroup>
  /** The groups of `groupById` they are not in now: no page of theirs opens. */
  closed: ReadonlySet<GroupId>
  /** The days of the `closed` groups: shown, never linked. */
  closedDays: ClosedDays
  /** Years they played in, newest first: the period chips. */
  years: readonly number[]
  /** In any period or group. */
  everPlayed: boolean
}

/** When a championship game was played, for the period: kick-off, else its time, else its end. */
function playedAt(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt ?? match.endedAt
}

export function useCareer(
  playerId: PlayerId,
  period: Period,
  /** One group's days only; without it, everywhere. */
  groupId: GroupId | undefined,
): Career {
  const memberships = useMembershipsOf(playerId)
  const groups = useGroups()
  const allSessions = useAllSessions()
  const allCompetitions = useCompetitions()
  const allMatches = useMatches()
  const answers = useAttendancesOf(playerId)
  const outside = useCareerOutside()

  const finished = useMemo(
    () => allMatches.filter((match) => match.status === 'finished'),
    [allMatches],
  )
  /*
   * Where they may have played, including any they were on the list of or
   * lined up in (a guest, a hired goalkeeper, a championship with no group).
   * The projection then keeps only the days they played.
   */
  const { sessions: local, competitions: localCompetitions } = useMemo(() => {
    const mine = new Set(memberships.map((membership) => membership.groupId))
    const sessionIds = new Set<SessionId>(answers.map((row) => row.sessionId))
    const competitionIds = new Set<CompetitionId>()
    for (const match of finished) {
      const worn = match.context.sides
      if (!worn) continue
      if (
        !squadOf(worn.home.lineup).includes(playerId) &&
        !squadOf(worn.away.lineup).includes(playerId)
      ) {
        continue
      }
      if (match.context.kind === 'session') sessionIds.add(match.context.sessionId)
      else competitionIds.add(match.context.competitionId)
    }
    return {
      sessions: allSessions.filter(
        (session) =>
          session.status === 'finished' &&
          (mine.has(session.groupId) || sessionIds.has(session.id)),
      ),
      competitions: allCompetitions.filter(
        (competition) =>
          (competition.groupId !== undefined && mine.has(competition.groupId)) ||
          competitionIds.has(competition.id) ||
          competition.teams.some((team) => teamRoster(team).includes(playerId)),
      ),
    }
  }, [memberships, answers, finished, allSessions, allCompetitions, playerId])

  const sessionIds = useMemo(() => local.map((session) => session.id), [local])
  const localMatches = useMemo(() => {
    const ofSessions = new Set<string>(sessionIds)
    const ofCompetitions = new Set<string>(localCompetitions.map((competition) => competition.id))
    return finished.filter((match) =>
      match.context.kind === 'session'
        ? ofSessions.has(match.context.sessionId)
        : ofCompetitions.has(match.context.competitionId),
    )
  }, [finished, sessionIds, localCompetitions])
  const matchIds = useMemo(() => localMatches.map((match) => match.id), [localMatches])
  const events = useMatchEvents(matchIds)
  const localEvents = useMemo(() => groupEventsByMatch(events), [events])
  const allTallies = useTallies(sessionIds)
  const localTallies = useMemo(() => currentTallies(allTallies), [allTallies])
  const localAttendances = useAttendancesOfSessions(sessionIds)
  const localPolls = usePollsOfSessions(sessionIds)

  /* What the lists hold wins: a served day joins only where no list has its row. */
  const served = useMemo(() => {
    const all = careerOutsideInput(outside, playerId)
    const knownSessions = new Set<string>(allSessions.map((session) => session.id))
    const knownCompetitions = new Set<string>(allCompetitions.map((competition) => competition.id))
    const knownMatches = new Set<string>(allMatches.map((match) => match.id))
    const sessions = all.sessions.filter((session) => !knownSessions.has(session.id))
    const kept = new Set<string>(sessions.map((session) => session.id))
    const matches = all.matches.filter(
      (match) =>
        !knownMatches.has(match.id) &&
        (match.context.kind === 'session'
          ? kept.has(match.context.sessionId)
          : !knownCompetitions.has(match.context.competitionId)),
    )
    return {
      sessions,
      competitions: all.competitions.filter(
        (competition) => !knownCompetitions.has(competition.id),
      ),
      matches,
      eventsByMatch: all.eventsByMatch,
      tallies: [...all.tallies].filter(([sessionId]) => kept.has(sessionId)),
      attendances: all.attendances.filter((row) => kept.has(row.sessionId)),
      polls: all.polls.filter((poll) => kept.has(poll.sessionId)),
    }
  }, [outside, playerId, allSessions, allCompetitions, allMatches])

  const sessions = useMemo(() => [...local, ...served.sessions], [local, served])
  const competitions = useMemo(
    (): readonly StatsCompetition[] => [...localCompetitions, ...served.competitions],
    [localCompetitions, served],
  )
  const matches = useMemo(() => [...localMatches, ...served.matches], [localMatches, served])
  const eventsByMatch = useMemo(() => {
    if (served.matches.length === 0) return localEvents
    const merged = new Map(localEvents)
    for (const match of served.matches) {
      merged.set(match.id, served.eventsByMatch.get(match.id) ?? [])
    }
    return merged
  }, [localEvents, served])
  const tallies = useMemo(
    () =>
      served.tallies.length === 0 ? localTallies : new Map([...localTallies, ...served.tallies]),
    [localTallies, served],
  )
  const attendances = useMemo(
    () => [...localAttendances, ...served.attendances],
    [localAttendances, served],
  )
  const polls = useMemo(() => [...localPolls, ...served.polls], [localPolls, served])

  /* Their groups as the lists have them; the others by the label the API gave. */
  const groupById = useMemo(() => {
    const byId = new Map<GroupId, CareerGroup>()
    for (const label of outside.groups) {
      const left = label.joinedAt !== undefined || label.leftAt !== undefined
      byId.set(label.groupId, {
        id: label.groupId,
        name: label.name,
        ...(label.icon === undefined ? {} : { icon: label.icon }),
        ...(label.colour === undefined ? {} : { colour: label.colour }),
        outside: left ? { left: { joinedAt: label.joinedAt, leftAt: label.leftAt } } : {},
      })
    }
    const mine = new Set(memberships.map((membership) => membership.groupId))
    for (const group of groups) {
      if (mine.has(group.id) || !byId.has(group.id)) byId.set(group.id, group)
    }
    return byId
  }, [outside, groups, memberships])
  const closed = useMemo(
    () =>
      new Set<GroupId>(
        [...groupById.values()].flatMap((group) => (group.outside === undefined ? [] : [group.id])),
      ),
    [groupById],
  )

  const closedDays = useMemo(
    (): ClosedDays => ({
      sessions: new Set(
        sessions.flatMap((session) => (closed.has(session.groupId) ? [session.id] : [])),
      ),
      competitions: new Set(
        competitions.flatMap((competition) =>
          competition.groupId !== undefined && closed.has(competition.groupId)
            ? [competition.id]
            : [],
        ),
      ),
    }),
    [sessions, competitions, closed],
  )

  /* Rows only: partners and rivals are a group's, and this reads one person. */
  const whole = useMemo(
    (): GroupStatsInput => ({
      sessions,
      competitions,
      matches,
      eventsByMatch,
      tallies,
      attendances,
      polls,
      detail: 'players',
    }),
    [sessions, competitions, matches, eventsByMatch, tallies, attendances, polls],
  )
  const wholeStats = useMemo(() => groupStats(whole), [whole])

  /* The chips offer what the person has, whatever is picked now. */
  const { played, years } = useMemo(() => {
    const row = wholeStats.players.get(playerId)
    const competitionGroup = new Map(
      competitions.map((competition) => [competition.id, competition.groupId]),
    )
    const daysIn = new Map<GroupId, number>()
    const yearsPlayed = new Set<number>()
    for (const day of wholeStats.days) {
      if (row?.occasions.has(occasionKey(day.occasion)) !== true) continue
      if (day.startsAt !== null) yearsPlayed.add(new Date(day.startsAt).getFullYear())
      const of =
        day.occasion.kind === 'session'
          ? day.session?.groupId
          : competitionGroup.get(day.occasion.competitionId)
      if (of !== undefined) daysIn.set(of, (daysIn.get(of) ?? 0) + 1)
    }
    return {
      played: [...groupById.values()]
        .filter((group) => daysIn.has(group.id))
        .sort((a, b) => (daysIn.get(b.id) ?? 0) - (daysIn.get(a.id) ?? 0)),
      years: [...yearsPlayed].sort((a, b) => b - a),
    }
  }, [wholeStats, competitions, groupById, playerId])

  const input = useMemo((): GroupStatsInput => {
    if (period.kind === 'all' && groupId === undefined) return whole
    const today = new Date(now())
    const chosenCompetitions =
      groupId === undefined
        ? whole.competitions
        : whole.competitions.filter((competition) => competition.groupId === groupId)
    return {
      ...whole,
      sessions: whole.sessions.filter(
        (session) =>
          (groupId === undefined || session.groupId === groupId) &&
          within(period, session.startsAt, today, defaultTimeZone),
      ),
      competitions: chosenCompetitions,
      /* A period cuts a championship by the date of each game, as the group's screen does. */
      matches: whole.matches.filter((match) => {
        if (match.context.kind === 'session' || period.kind === 'all') return true
        const at = playedAt(match)
        return at !== undefined && within(period, at, today, defaultTimeZone)
      }),
    }
  }, [whole, period, groupId])
  const stats = useMemo(
    () => (input === whole ? wholeStats : groupStats(input)),
    [input, whole, wholeStats],
  )

  return {
    input,
    stats,
    row: stats.players.get(playerId),
    groups: played,
    groupById,
    closed,
    closedDays,
    years,
    everPlayed: wholeStats.players.get(playerId) !== undefined,
  }
}
