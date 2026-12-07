import {
  competitionPlaces,
  placeList,
  occupancyOf,
  slotsOf,
  type Competition,
  type CompetitionId,
  type GameSpan,
  type Group,
  type GroupId,
  type Occupied,
  type Session,
  type SessionId,
  type SessionSpan,
  type Venue,
} from '@repo/domain'
import { useMemo } from 'react'
import { useAllSessions, useBookings, useCompetitions, useGroups, useMatches } from '@/lib/data'

export type Agenda = {
  /** Everything that takes the venue's courts, in order of time. */
  items: readonly Occupied[]
  groups: ReadonlyMap<GroupId, Group>
  sessions: ReadonlyMap<SessionId, Session>
  competitions: ReadonlyMap<CompetitionId, Competition>
}

/**
 * What is on at a venue: bookings, the peladas there nobody booked a court
 * for, and championship games. One projection, computed once per screen.
 */
export function useAgenda(venue: Venue): Agenda {
  const bookings = useBookings(venue.id)
  const allSessions = useAllSessions()
  const allCompetitions = useCompetitions()
  const matches = useMatches()
  const groups = useGroups()

  return useMemo(() => {
    const here = allSessions.filter(
      (session) => session.venueId === venue.id && session.status !== 'cancelled',
    )
    const sessions: SessionSpan[] = here.map((session) => ({
      sessionId: session.id,
      groupId: session.groupId,
      courtId: session.courtId,
      start: Date.parse(session.startsAt),
    }))
    /* A championship plays here when any of its venues is this one (architecture.md 18 "Places"). */
    const competitions = allCompetitions.filter((row) =>
      placeList(competitionPlaces(row)).some((use) => use.venueId === venue.id),
    )
    const courtsHere = new Set(venue.courts.map((court) => court.id))
    const games: GameSpan[] = competitions.flatMap((competition) =>
      slotsOf(
        matches.filter(
          (match) =>
            match.context.kind === 'competition' && match.context.competitionId === competition.id,
        ),
        competition.matchMinutes,
      )
        /* A game's court names its venue; one with no court yet is at the main venue. */
        .filter((slot) =>
          slot.courtId === undefined
            ? competition.venueId === venue.id
            : courtsHere.has(slot.courtId),
        )
        .map((slot) => ({
          matchId: slot.match.id,
          competitionId: competition.id,
          courtId: slot.courtId,
          start: slot.start,
          end: slot.end,
        })),
    )
    return {
      items: occupancyOf({ bookings, sessions, games }),
      groups: new Map(groups.map((group) => [group.id, group])),
      /* Every pelada, not only the ones here: a booking may point at one that moved away. */
      sessions: new Map(allSessions.map((session) => [session.id, session])),
      competitions: new Map(allCompetitions.map((row) => [row.id, row])),
    }
  }, [venue.id, bookings, allSessions, allCompetitions, matches, groups])
}
