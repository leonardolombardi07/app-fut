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
  coreSubject,
  cupSubject,
  daySubject,
  groupEventsByMatch,
  useAttendancesOfSessions,
  useGroupBonds,
  useGroupCompetitions,
  useHeldMatch,
  useMatches,
  useMatchEvents,
  useMemberships,
  usePlayers,
  useSessions,
  useToday,
  useViewer,
} from '@/lib/data'

/** `null` when the viewer may review them. */
export type ReviewRefusalOf = (playerId: PlayerId, about?: ReviewAbout) => ReviewRefusal | null

/** The group's players, and the pelada's or championship's when a review is about one. */
export function reviewSubjects(groupId: GroupId, about: ReviewAbout | undefined) {
  const group = coreSubject(groupId)
  switch (about?.kind) {
    case 'session':
      return [group, daySubject(about.sessionId)]
    case 'competition':
    case 'day':
      return [group, cupSubject(about.competitionId)]
    case 'match':
    case undefined:
      return [group]
  }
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

/**
 * The same rule over the history a screen holds. Without the group's whole
 * history, never played together cannot be told: give every refusal an
 * `about` the history covers (`dayAbout`, `championshipAbout`).
 */
export function useRefusalWith(groupId: GroupId, known: AboutHistory): ReviewRefusalOf {
  const viewer = useViewer()
  const players = usePlayers([coreSubject(groupId)])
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

const noSessionIds: SessionId[] = []

/**
 * The rows of one link, and no other: a pelada and its games when the link
 * is a pelada or one of its games (`dayAbout`), a championship's games when
 * it is a championship, one of its days or games (`championshipAbout`).
 * Nothing for no link. Enough for `useRefusalWith` to answer about it.
 */
export function useAboutRows(groupId: GroupId, about: ReviewAbout | undefined): AboutHistory {
  const sessions = useSessions(groupId)
  const competitions = useGroupCompetitions(groupId)
  /* A sheet about one game opens over that game's page, which holds its subject. */
  const linked = useHeldMatch(about?.kind === 'match' ? about.matchId : undefined)
  const anchor = useMemo(() => {
    if (about === undefined) return undefined
    if (about.kind === 'session') return { kind: 'session' as const, id: about.sessionId }
    if (about.kind === 'match') {
      if (linked === undefined) return undefined
      return linked.context.kind === 'session'
        ? { kind: 'session' as const, id: linked.context.sessionId }
        : { kind: 'competition' as const, id: linked.context.competitionId }
    }
    return { kind: 'competition' as const, id: about.competitionId }
  }, [about, linked])
  const held = useMemo(
    () =>
      anchor === undefined
        ? []
        : [anchor.kind === 'session' ? daySubject(anchor.id) : cupSubject(anchor.id)],
    [anchor],
  )
  const allMatches = useMatches(held)
  const session =
    anchor?.kind === 'session' ? sessions.find((row) => row.id === anchor.id) : undefined
  const competition =
    anchor?.kind === 'competition' ? competitions.find((row) => row.id === anchor.id) : undefined
  const matches = useMemo(
    () =>
      allMatches.filter((match) =>
        session !== undefined
          ? match.context.kind === 'session' &&
            match.context.sessionId === session.id &&
            match.status !== 'discarded'
          : competition !== undefined &&
            match.context.kind === 'competition' &&
            match.context.competitionId === competition.id,
      ),
    [allMatches, competition, session],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(held, matchIds)
  const sessionIds = useMemo(() => (session === undefined ? noSessionIds : [session.id]), [session])
  const attendances = useAttendancesOfSessions(sessionIds)
  return useMemo(() => {
    const eventsByMatch = groupEventsByMatch(events)
    if (session !== undefined) {
      return dayAbout(session, attendances, { matches, eventsByMatch })
    }
    if (competition !== undefined) {
      return championshipAbout({ competition, matches, events: eventsByMatch })
    }
    return { present: noPresence, sessions: [], matches: [], eventsByMatch, competitions: [] }
  }, [attendances, competition, events, matches, session])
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
  const players = usePlayers([coreSubject(groupId)])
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
