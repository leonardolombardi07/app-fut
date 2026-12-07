import {
  competitionPlaces,
  placeCourts,
  type Competition,
  type Court,
  type CourtId,
  type ScheduleCourt,
} from '@repo/domain'
import { useCallback, useMemo } from 'react'
import { useVenues } from '@/lib/data'

/**
 * The courts as assisted scheduling takes them: each with the opening hours
 * of its venue, so no game is proposed while the place is closed. Hours
 * nobody filled in rule nothing out. With no court at all, one unnamed court.
 */
export function useScheduleCourts(
  competition: Competition,
): (courts: readonly Court[]) => ScheduleCourt[] {
  const venues = useVenues()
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
