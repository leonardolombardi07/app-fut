import {
  occupancyOf,
  type CompetitionId,
  type GameSpan,
  type GroupId,
  type Occupied,
  type QueryResult,
  type SessionId,
  type SessionSpan,
  type Venue,
} from '@repo/domain'
import { useMemo } from 'react'
import { useBookings, useVenueAgenda } from '@/lib/data'

type Answer = QueryResult<'venueAgenda'>

/** A pelada here (or named by a booking here), as anyone may know it; `name` only to its people and the venue. */
export type AgendaSession = Omit<Answer['sessions'][number], 'sessionId'> & { id: SessionId }
export type AgendaCompetition = Omit<Answer['competitions'][number], 'competitionId'> & {
  id: CompetitionId
}
/** Name and look, and its usual days here. */
export type AgendaGroup = Omit<Answer['groups'][number], 'groupId'> & { id: GroupId }

export type Agenda = {
  /** In order of time. */
  items: readonly Occupied[]
  groups: ReadonlyMap<GroupId, AgendaGroup>
  sessions: ReadonlyMap<SessionId, AgendaSession>
  competitions: ReadonlyMap<CompetitionId, AgendaCompetition>
}

/**
 * Computed once per screen. The bookings are the live list (shared); the
 * peladas, games and groups come from every group through `venueAgenda`.
 */
export function useAgenda(venue: Venue): Agenda {
  const bookings = useBookings(venue.id)
  const answer = useVenueAgenda(venue.id)

  return useMemo(() => {
    const sessions: SessionSpan[] = answer.sessions
      .filter((session) => session.venueId === venue.id && session.status !== 'cancelled')
      .map((session) => ({
        sessionId: session.sessionId,
        groupId: session.groupId,
        courtId: session.courtId,
        start: Date.parse(session.startsAt),
        minutes: session.durationMinutes,
      }))
    const games: GameSpan[] = answer.games.map((game) => ({
      matchId: game.matchId,
      competitionId: game.competitionId,
      courtId: game.courtId,
      start: game.start,
      end: game.end,
    }))
    return {
      items: occupancyOf({ bookings, sessions, games }),
      groups: new Map(
        answer.groups.map(({ groupId, ...group }) => [groupId, { ...group, id: groupId }]),
      ),
      /* Every pelada named here, not only the ones still here: a booking may point at one that moved away. */
      sessions: new Map(
        answer.sessions.map(({ sessionId, ...session }) => [
          sessionId,
          { ...session, id: sessionId },
        ]),
      ),
      competitions: new Map(
        answer.competitions.map(({ competitionId, ...competition }) => [
          competitionId,
          { ...competition, id: competitionId },
        ]),
      ),
    }
  }, [venue.id, bookings, answer])
}
