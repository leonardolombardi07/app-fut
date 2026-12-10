import {
  aboutFacts,
  aboutKey,
  isMinorOn,
  type AboutFacts,
  presentBySession,
  reviewRefusal,
  sessionsTogether,
  type AboutHistory,
  type GroupId,
  type PlayerId,
  type ReviewAbout,
  type ReviewRefusal,
  type Standing,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  type GroupInsights,
  groupEventsByMatch,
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
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const peladas = usePeladaHistory(groupId, insights)
  const today = useToday()
  const known = history ?? peladas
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

/** Who the viewer may review from a players table's rows, about what the table is of or at all. */
export function useTableReview(
  groupId: GroupId,
  insights: GroupInsights,
  about?: ReviewAbout,
  history?: AboutHistory,
): { groupId: GroupId; about?: ReviewAbout; mayReview: (playerId: PlayerId) => boolean } {
  const refusal = useReviewRefusal(groupId, insights, history)
  return useMemo(
    () => ({
      groupId,
      ...(about === undefined ? {} : { about }),
      mayReview: (playerId: PlayerId) =>
        (about !== undefined && refusal(playerId, about) === null) || refusal(playerId) === null,
    }),
    [about, groupId, refusal],
  )
}
