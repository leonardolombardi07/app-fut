import { type QueryResult, type VenueId } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

/**
 * What takes a venue's courts and who plays there, from every group:
 * answered by the API (`venueAgenda`), since a list gives a reader only their
 * own groups' peladas and championships. Waits for its answer.
 */
export function useVenueAgenda(venueId: VenueId): QueryResult<'venueAgenda'> {
  const inputs = useMemo(() => [{ venueId }], [venueId])
  const [answer] = useNamedQueries('venueAgenda', inputs)
  return (
    answer ?? {
      sessions: [],
      competitions: [],
      games: [],
      groups: [],
      inUse: false,
      usedBesidesBookings: false,
    }
  )
}
