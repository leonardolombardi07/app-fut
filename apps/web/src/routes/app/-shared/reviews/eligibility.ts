import {
  aboutFacts,
  aboutKey,
  isMinorOn,
  pairKey,
  type AboutFacts,
  presentBySession,
  reviewRefusal,
  sessionsTogether,
  type AboutHistory,
  type GroupId,
  type PlayerId,
  type ReviewAbout,
  type ReviewRefusal,
  type Attendance,
  type Match,
  type MatchEvent,
  type MatchId,
  type Session,
  type SessionId,
  type Standing,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  type GroupInsights,
  groupEventsByMatch,
  useGroupBonds,
  useGroupCompetitions,
  useMatchEvents,
  useMatches,
  useMemberships,
  usePlayers,
  useSessions,
  useToday,
  useViewer,
} from '@/lib/data'

/** `null` when the viewer may review them. */
export type ReviewRefusalOf = (playerId: PlayerId, about?: ReviewAbout) => ReviewRefusal | null

/** Championship links need `useAboutHistory`. */
function usePeladaHistory(groupId: GroupId, insights: GroupInsights): AboutHistory {
  const sessions = useSessions(groupId)
  const { history } = insights
  return useMemo(
    () => ({
      present: presentBySession({
        attendances: history.attendances,
        matches: history.matches,
        eventsByMatch: history.eventsByMatch,
      }),
      sessions,
      matches: history.matches,
      eventsByMatch: history.eventsByMatch,
      competitions: [],
    }),
    [history, sessions],
  )
}

const noPresence: AboutHistory['present'] = new Map<SessionId, ReadonlySet<PlayerId>>()

/**
 * One day's own rows, which its screen holds: enough for a review about this
 * pelada or one of its games, and no other day's.
 */
export function dayAbout(
  session: Pick<Session, 'id' | 'groupId' | 'status' | 'startsAt'>,
  attendances: readonly Attendance[],
  play: { matches: readonly Match[]; eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]> },
): AboutHistory {
  return {
    present: presentBySession({ attendances, ...play }),
    sessions: [session],
    matches: play.matches,
    eventsByMatch: play.eventsByMatch,
    competitions: [],
  }
}

/**
 * A championship's own games, which its screens hold: enough for a review
 * about it, one of its days or one of its games.
 */
export function championshipAbout(championship: {
  competition: AboutHistory['competitions'][number]
  matches: readonly Match[]
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
}): AboutHistory {
  return {
    present: noPresence,
    sessions: [],
    matches: championship.matches,
    eventsByMatch: championship.events,
    competitions: [championship.competition],
  }
}

/** Reads the championships' games and logs, so only the review sheet and championship screens ask for it. */
export function useAboutHistory(groupId: GroupId, insights: GroupInsights): AboutHistory {
  const peladas = usePeladaHistory(groupId, insights)
  const competitions = useGroupCompetitions(groupId)
  const allMatches = useMatches()
  const games = useMemo(() => {
    const ids = new Set(competitions.map((competition) => competition.id))
    return allMatches.filter(
      (match) => match.context.kind === 'competition' && ids.has(match.context.competitionId),
    )
  }, [allMatches, competitions])
  const gameIds = useMemo(() => games.map((match) => match.id), [games])
  const events = useMatchEvents(gameIds)
  return useMemo(() => {
    const gameEvents = groupEventsByMatch(events)
    return {
      ...peladas,
      matches: [...peladas.matches, ...games],
      eventsByMatch: new Map([...peladas.eventsByMatch, ...gameEvents]),
      competitions,
    }
  }, [competitions, events, games, peladas])
}

/**
 * The rule the API enforces (`reviewRefusal`). A link to a championship needs
 * `history` from `useAboutHistory`; without it only peladas are known.
 */
export function useReviewRefusal(
  groupId: GroupId,
  insights: GroupInsights,
  history?: AboutHistory,
): ReviewRefusalOf {
  const peladas = usePeladaHistory(groupId, insights)
  return useRefusalWith(groupId, history ?? peladas)
}

/**
 * The same rule over the history a screen holds. Without the group's whole
 * history, never played together cannot be told: give every refusal an
 * `about` the history covers (`dayAbout`, `championshipAbout`).
 */
export function useRefusalWith(groupId: GroupId, known: AboutHistory): ReviewRefusalOf {
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const today = useToday()
  return useMemo(() => {
    const standings = new Map<PlayerId, Standing>(
      memberships.map((row) => [row.playerId, row.role]),
    )
    /* A link's facts read every game of it: worked out once per link, not once per row. */
    const facts = new Map<string, AboutFacts | null>()
    function factsOf(about: ReviewAbout): AboutFacts | null {
      const key = aboutKey(about)
      if (!facts.has(key)) facts.set(key, aboutFacts(about, groupId, known))
      return facts.get(key) ?? null
    }
    return function refusal(playerId: PlayerId, about?: ReviewAbout) {
      return reviewRefusal({
        reviewer: { id: viewer.playerId, standing: standings.get(viewer.playerId) ?? 'outsider' },
        player: {
          id: playerId,
          standing: standings.get(playerId) ?? 'outsider',
          minor: isMinorOn(players.get(playerId) ?? { ageBand: 'adult' }, today),
        },
        sharedSessions: sessionsTogether(known.present, viewer.playerId, playerId),
        ...(about === undefined ? {} : { about: factsOf(about) }),
      })
    }
  }, [groupId, known, memberships, players, today, viewer.playerId])
}

/**
 * Who the viewer may review from a players table of one pelada or
 * championship: about it, from the rows its screen holds (`dayAbout`,
 * `championshipAbout`), or else overall, from the served bonds
 * (`useOverallReview`), so a game of a day not yet over counts only once the
 * day is, as a send counts it.
 */
export function useLinkedReview(
  groupId: GroupId,
  about: ReviewAbout,
  known: AboutHistory,
): { groupId: GroupId; about: ReviewAbout; mayReview: (playerId: PlayerId) => boolean } {
  const refusal = useRefusalWith(groupId, known)
  const overall = useOverallReview(groupId)
  return useMemo(
    () => ({
      groupId,
      about,
      mayReview: (playerId: PlayerId) =>
        refusal(playerId, about) === null || overall.mayReview(playerId),
    }),
    [about, groupId, overall, refusal],
  )
}

/**
 * Who the viewer may give an overall impression to, from a group's served
 * bonds: the days two people were both at are counted as a send counts them
 * (`useGroupBonds`, finished days, tonight's once it is over), so a table
 * with no link reads no history. A link needs `useLinkedReview`.
 */
export function useOverallReview(groupId: GroupId): {
  groupId: GroupId
  mayReview: (playerId: PlayerId) => boolean
} {
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const today = useToday()
  /* Days together only: ties are not part of the rule. */
  const bonds = useGroupBonds(groupId, false)
  return useMemo(() => {
    const standings = new Map<PlayerId, Standing>(
      memberships.map((row) => [row.playerId, row.role]),
    )
    const reviewer = { id: viewer.playerId, standing: standings.get(viewer.playerId) ?? 'outsider' }
    return {
      groupId,
      mayReview: (playerId: PlayerId) =>
        reviewRefusal({
          reviewer,
          player: {
            id: playerId,
            standing: standings.get(playerId) ?? 'outsider',
            minor: isMinorOn(players.get(playerId) ?? { ageBand: 'adult' }, today),
          },
          sharedSessions: bonds.get(pairKey(viewer.playerId, playerId))?.sessionsTogether ?? 0,
        }) === null,
    }
  }, [bonds, groupId, memberships, players, today, viewer.playerId])
}
