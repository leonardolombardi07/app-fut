import {
  competitionPlaces,
  placeCourts,
  type Competition,
  type Court,
  type CourtId,
  type ScheduleCourt,
} from '@repo/domain'
import { useCallback, useMemo } from 'react'
import { coreSubject, cupSubject, useNamedVenues } from '@/lib/data'

/**
 * Each with the opening hours of its venue. Hours nobody filled in rule
 * nothing out. With no court at all, one unnamed court.
 */
export function useScheduleCourts(
  competition: Competition,
): (courts: readonly Court[]) => ScheduleCourt[] {
  const venues = useNamedVenues([
    cupSubject(competition.id),
    ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
  ])
  const hours = useMemo(
    () =>
      new Map<CourtId, ScheduleCourt['hours']>(
        placeCourts(venues, competitionPlaces(competition)).flatMap(({ venue, courts }) =>
          courts.map((court) => [court.id, venue.hours] as const),
        ),
      ),
    [venues, competition],
  )
  return useCallback(
    (courts: readonly Court[]) =>
      courts.length === 0
        ? [{ courtId: null, hours: [] }]
        : courts.map((court) => ({ courtId: court.id, hours: hours.get(court.id) ?? [] })),
    [hours],
  )
}
