import {
  sameDraftContext,
  type Attendance,
  type MediaContext,
  type MediaId,
  type MediaNote,
  type Poll,
  type Session,
  type Competition,
  type CompetitionId,
  type GroupId,
  type Match,
  type MatchEvent,
  type MatchId,
  type NextMatchPlan,
  type PlayerId,
  type Ruling,
  type SeriesId,
  type SessionId,
  type SessionTeam,
  type TeamDraft,
  type TeamDraftContext,
  type SubjectKey,
  type Row,
} from '@repo/domain'
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'
import {
  coreSubject,
  cupSubject,
  daySubject,
  distinctKeys,
  subjectOfContext,
  useSubjectRows,
} from './subjects/rows'
import { useSubjectsReady } from './subjects/ready'

/*
 * The day's and the championship's rows, read from their subjects (piece 9,
 * block A): `day:<session>` holds a pelada's list, teams, next match, drafts
 * and games; `cup:<championship>` a championship's games, drafts and log;
 * `core:<group>` the championships a group runs. Every reader of a resource an
 * optimistic command writes reads here, so those commands can wait in the
 * outbox (data-loading.md section 6).
 */

const noAttendances: Attendance[] = []
const noTeams: SessionTeam[] = []
const noCompetitions: Competition[] = []
const noDrafts: TeamDraft[] = []
const noMatches: Match[] = []
const noEvents: MatchEvent[] = []
const noTallies: Row<'tallies'>[] = []
const noPolls: Poll[] = []
const noNotes: MediaNote[] = []

/** A pelada itself, from its day: what every screen of the day starts from. */
export function useSession(sessionId: SessionId): Session | undefined {
  useSubjectsReady(daySubject(sessionId))
  const rows = useSubjectRows('sessions')
  return useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.id, sessionId))
          .findOne(),
  ).data
}

/**
 * A day already held, by id, without waiting: for a reader that waits for
 * the day itself beside other reads (a review sheet over the day it is about).
 */
export function useHeldSession(sessionId: SessionId | undefined): Session | undefined {
  const rows = useSubjectRows('sessions')
  return useLiveQuery((q) =>
    rows === undefined || sessionId === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.id, sessionId))
          .findOne(),
  ).data
}

/** The tallies of the peladas named, each from its own day. */
export function useTallies(sessionIds: SessionId[]): Row<'tallies'>[] {
  useSubjectsReady(...distinctKeys(sessionIds.map(daySubject)))
  const rows = useSubjectRows('tallies')
  return (
    useLiveQuery((q) =>
      rows === undefined || sessionIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.sessionId, sessionIds)),
    ).data ?? noTallies
  )
}

export function usePolls(sessionId: SessionId): Poll[] {
  return usePollsOfSessions([sessionId])
}

/** The polls of many peladas at once, e.g. a list of days with their winners. */
export function usePollsOfSessions(sessionIds: SessionId[]): Poll[] {
  useSubjectsReady(...distinctKeys(sessionIds.map(daySubject)))
  const rows = useSubjectRows('polls')
  return (
    useLiveQuery((q) =>
      rows === undefined || sessionIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.sessionId, sessionIds)),
    ).data ?? noPolls
  )
}

/** The subject a media item's notes travel with: its pelada's day or its championship. */
function subjectOfMedia(context: MediaContext): SubjectKey {
  return context.kind === 'session'
    ? daySubject(context.sessionId)
    : cupSubject(context.competitionId)
}

/** One item's notes, removed ones included: callers use `shownNotes`. */
export function useMediaNotes(context: MediaContext, mediaId: MediaId): MediaNote[] {
  useSubjectsReady(subjectOfMedia(context))
  const rows = useSubjectRows('mediaNotes')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.mediaId, mediaId)),
    ).data ?? noNotes
  )
}

/** How many notes each item of a pelada's or a championship's media has, removed ones left out. */
export function useNoteCounts(context: MediaContext): Map<MediaId, number> {
  useSubjectsReady(subjectOfMedia(context))
  const rows = useSubjectRows('mediaNotes')
  const data = useLiveQuery((q) => (rows === undefined ? undefined : q.from({ row: rows }))).data
  return useMemo(() => {
    const counts = new Map<MediaId, number>()
    for (const note of data ?? noNotes) {
      if (note.removedAt !== undefined) continue
      counts.set(note.mediaId, (counts.get(note.mediaId) ?? 0) + 1)
    }
    return counts
  }, [data])
}

/**
 * The games of the days and championships named (`daySubject`, `cupSubject`), each
 * from its own subject. Callers filter by context as before: rows of other
 * held subjects share the collection.
 */
export function useMatches(keys: readonly SubjectKey[]): Match[] {
  useSubjectsReady(...distinctKeys(keys))
  const rows = useSubjectRows('matches')
  return (
    useLiveQuery((q) =>
      rows === undefined || keys.length === 0 ? undefined : q.from({ row: rows }),
    ).data ?? noMatches
  )
}

/** The events of the games named, read from the subjects that hold those games. */
export function useMatchEvents(keys: readonly SubjectKey[], matchIds: MatchId[]): MatchEvent[] {
  useSubjectsReady(...distinctKeys(keys))
  const rows = useSubjectRows('matchEvents')
  return (
    useLiveQuery((q) =>
      rows === undefined || matchIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.matchId, matchIds)),
    ).data ?? noEvents
  )
}

/**
 * A game already held by the screen beneath (its day's or championship's
 * page), found by id alone, holding nothing: a sheet over that page names a
 * game whose subject it does not know.
 */
export function useHeldMatch(matchId: MatchId | undefined): Match | undefined {
  const rows = useSubjectRows('matches')
  return useLiveQuery((q) =>
    rows === undefined || matchId === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.id, matchId))
          .findOne(),
  ).data
}

export function useAttendances(sessionId: SessionId): Attendance[] {
  useSubjectsReady(daySubject(sessionId))
  const rows = useSubjectRows('attendances')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.sessionId, sessionId)),
    ).data ?? noAttendances
  )
}

/** The lists of several peladas, each from its own day's subject. */
export function useAttendancesOfSessions(sessionIds: SessionId[]): Attendance[] {
  useSubjectsReady(...distinctKeys(sessionIds.map(daySubject)))
  const rows = useSubjectRows('attendances')
  return (
    useLiveQuery((q) =>
      rows === undefined || sessionIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.sessionId, sessionIds)),
    ).data ?? noAttendances
  )
}

export function useSessionTeams(sessionId: SessionId): SessionTeam[] {
  useSubjectsReady(daySubject(sessionId))
  const rows = useSubjectRows('teams')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.sessionId, sessionId)),
    ).data ?? noTeams
  )
}

/**
 * What was said about the session's next match, shared by everyone on the
 * day. `undefined`: nothing was said, so the next match is the proposal.
 */
export function useNextMatch(sessionId: SessionId): NextMatchPlan | undefined {
  useSubjectsReady(daySubject(sessionId))
  const rows = useSubjectRows('nextMatches')
  return useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q.from({ row: rows }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data?.[0]
}

/**
 * The drafts of a day's or a championship's teams, oldest first
 * (architecture.md section 18, "Team drafts"). Only who may edit the teams is shown them.
 * Drafts are few, so the context is matched here rather than in the query;
 * the caller keeps `context` stable (the compiler memoizes its literal).
 */
export function useTeamDrafts(context: TeamDraftContext): TeamDraft[] {
  useSubjectsReady(subjectOfContext(context))
  const rows = useSubjectRows('teamDrafts')
  const all = useLiveQuery((q) => (rows === undefined ? undefined : q.from({ row: rows }))).data
  return useMemo(
    () =>
      all === undefined
        ? noDrafts
        : all
            .filter((draft) => sameDraftContext(draft.context, context))
            .sort((a, b) => a.number - b.number || a.id.localeCompare(b.id)),
    [all, context],
  )
}

/** The championships one group runs; none while no group is named (a booking for the venue itself). */
export function useGroupCompetitions(groupId: GroupId | undefined): Competition[] {
  useSubjectsReady(...(groupId === undefined ? [] : [coreSubject(groupId)]))
  const rows = useSubjectRows('competitions')
  return (
    useLiveQuery((q) =>
      rows === undefined || groupId === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noCompetitions
  )
}

/**
 * The championships of several groups, from each group's core: what a game
 * of someone's week names (the championship, its teams), without its games.
 */
export function useCompetitionsOfGroups(groupIds: readonly GroupId[]): Competition[] {
  useSubjectsReady(...distinctKeys(groupIds.map(coreSubject)))
  const rows = useSubjectRows('competitions')
  return (
    useLiveQuery((q) =>
      rows === undefined || groupIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.groupId, [...groupIds])),
    ).data ?? noCompetitions
  )
}

/**
 * Every championship of one league. A group's league is in its core; a
 * league of no group is in no subject, so it is asked (`seriesCompetitions`).
 */
export function useSeriesCompetitions(
  seriesId: SeriesId | undefined,
  groupId: GroupId | undefined,
): Competition[] {
  const ofGroup = useGroupCompetitions(seriesId === undefined ? undefined : groupId)
  const [open] = useNamedQueries(
    'seriesCompetitions',
    seriesId === undefined || groupId !== undefined ? [] : [{ seriesId }],
  )
  return useMemo(() => {
    if (seriesId === undefined) return noCompetitions
    if (groupId === undefined) return open?.competitions ?? noCompetitions
    return ofGroup.filter((row) => row.series?.seriesId === seriesId)
  }, [seriesId, groupId, open, ofGroup])
}

export function useCompetition(competitionId: CompetitionId): Competition | undefined {
  useSubjectsReady(cupSubject(competitionId))
  const rows = useSubjectRows('competitions')
  return useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.id, competitionId))
          .findOne(),
  ).data
}

/** A championship's history, oldest first. */
export function useCompetitionLog(competitionId: CompetitionId) {
  useSubjectsReady(cupSubject(competitionId))
  const rows = useSubjectRows('competitionLog')
  const log = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.competitionId, competitionId))
          .orderBy(({ row }) => row.at, 'asc'),
  ).data
  return useMemo(() => log ?? [], [log])
}

/** When the viewer last read a championship's notices. */
export function useNoticesSeen(competitionId: CompetitionId, playerId: PlayerId) {
  useSubjectsReady(cupSubject(competitionId))
  const rows = useSubjectRows('noticesSeen')
  return useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) =>
            and(eq(row.competitionId, competitionId), eq(row.playerId, playerId)),
          ),
  ).data?.at(0)
}

/**
 * The group behind an open pelada or championship, for the shell, which knows
 * only the ids in the address. Either may be absent, and an open championship
 * has no group.
 */
export function useGroupIdBehind(
  sessionId: SessionId | undefined,
  competitionId: CompetitionId | undefined,
): GroupId | undefined {
  useSubjectsReady(
    ...(sessionId === undefined ? [] : [daySubject(sessionId)]),
    ...(competitionId === undefined ? [] : [cupSubject(competitionId)]),
  )
  const sessions = useSubjectRows('sessions')
  const competitions = useSubjectRows('competitions')
  const session = useLiveQuery((q) =>
    sessions === undefined || sessionId === undefined
      ? undefined
      : q
          .from({ row: sessions })
          .where(({ row }) => eq(row.id, sessionId))
          .findOne(),
  ).data
  const competition = useLiveQuery((q) =>
    competitions === undefined || competitionId === undefined
      ? undefined
      : q
          .from({ row: competitions })
          .where(({ row }) => eq(row.id, competitionId))
          .findOne(),
  ).data
  return session?.groupId ?? competition?.groupId
}

/** A championship's rulings, from its subject. */
export function useRulings(competitionId: CompetitionId): Ruling[] {
  return useRulingsIn(useMemo(() => [competitionId], [competitionId]))
}

/** The rulings of several championships, e.g. the divisions of a season. */
export function useRulingsIn(competitionIds: readonly CompetitionId[]): Ruling[] {
  useSubjectsReady(...distinctKeys(competitionIds.map(cupSubject)))
  const rows = useSubjectRows('rulings')
  return (
    useLiveQuery((q) =>
      rows === undefined || competitionIds.length === 0
        ? undefined
        : q.from({ row: rows }).where(({ row }) => inArray(row.competitionId, [...competitionIds])),
    ).data ?? noRulings
  )
}

const noRulings: Ruling[] = []
