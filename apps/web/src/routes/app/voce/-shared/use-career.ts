import {
  currentTallies,
  groupStats,
  occasionKey,
  squadOf,
  teamRoster,
  type CompetitionId,
  type Group,
  type GroupId,
  type GroupStats,
  type GroupStatsInput,
  type Match,
  type PlayerId,
  type PlayerStats,
  type SessionId,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  now,
  useAllSessions,
  useAttendancesOf,
  useAttendancesOfSessions,
  useCompetitions,
  useGroups,
  useMatchEvents,
  useMatches,
  useMembershipsOf,
  usePollsOfSessions,
  useTallies,
} from '@/lib/data'
import { within, type Period } from '../../-shared/stats/period'

/*
 * One person's statistics across every group: the same projection as a
 * group's (`groupStats`), over the peladas and championships of all the
 * places they played. Only their own row is read from it: what a group's
 * numbers say about anyone else stays in that group.
 *
 * The mock sends every row to every client, so the history is gathered here;
 * the real API serves a person their own history and nothing of the groups
 * they are not in (architecture.md 10 "What the mock fakes").
 */

export type Career = {
  /** What `stats` was computed from, for the games one by one (`playerHistory`). */
  input: GroupStatsInput
  /** Over the period and the group picked. Read the person's own row only. */
  stats: GroupStats
  row: PlayerStats | undefined
  /** The groups they have a day in, whatever the period: most days first. */
  groups: readonly Group[]
  /** Years they played in, newest first: the period chips. */
  years: readonly number[]
  /** Whether they have a day at all, in any period or group. */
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

  const finished = useMemo(
    () => allMatches.filter((match) => match.status === 'finished'),
    [allMatches],
  )
  /*
   * Where they may have played: every pelada and championship of their
   * groups, and any other they were on the list of or lined up in (a guest,
   * a hired goalkeeper, a championship with no group). The projection then
   * keeps only the days they played.
   */
  const { sessions, competitions } = useMemo(() => {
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

  const sessionIds = useMemo(() => sessions.map((session) => session.id), [sessions])
  const matches = useMemo(() => {
    const ofSessions = new Set<string>(sessionIds)
    const ofCompetitions = new Set<string>(competitions.map((competition) => competition.id))
    return finished.filter((match) =>
      match.context.kind === 'session'
        ? ofSessions.has(match.context.sessionId)
        : ofCompetitions.has(match.context.competitionId),
    )
  }, [finished, sessionIds, competitions])
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const eventsByMatch = useMemo(() => groupEventsByMatch(events), [events])
  const allTallies = useTallies(sessionIds)
  const tallies = useMemo(() => currentTallies(allTallies), [allTallies])
  const attendances = useAttendancesOfSessions(sessionIds)
  const polls = usePollsOfSessions(sessionIds)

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
      played: groups
        .filter((group) => daysIn.has(group.id))
        .sort((a, b) => (daysIn.get(b.id) ?? 0) - (daysIn.get(a.id) ?? 0)),
      years: [...yearsPlayed].sort((a, b) => b - a),
    }
  }, [wholeStats, competitions, groups, playerId])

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
          within(period, session.startsAt, today),
      ),
      competitions: chosenCompetitions,
      /* A period cuts a championship by the date of each game, as the group's screen does. */
      matches: whole.matches.filter((match) => {
        if (match.context.kind === 'session' || period.kind === 'all') return true
        const at = playedAt(match)
        return at !== undefined && within(period, at, today)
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
    years,
    everPlayed: wholeStats.players.get(playerId) !== undefined,
  }
}
