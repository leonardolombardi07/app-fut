import { holdsCourt, type Venue } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import {
  deleteVenue,
  useAllSessions,
  useBookings,
  useCompetitions,
  useGroups,
  useVenueChanges,
  useViewer,
} from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../-shared/confirm-delete'
import { type VenueAccess } from './access'

/**
 * The venue's "more" menu, with deleting it: for whoever added it or may edit
 * it, and only once nothing uses it, as the API checks.
 */
export function DeleteVenue({ venue, access }: { venue: Venue; access: VenueAccess }) {
  const viewer = useViewer()
  const added = useVenueChanges(venue.id).some(
    (change) => change.kind === 'created' && change.by === viewer.playerId,
  )
  if (!access.editable && !added) return null
  return <Delete venue={venue} />
}

function Delete({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const sessions = useAllSessions()
  const groups = useGroups()
  const competitions = useCompetitions()
  const bookings = useBookings(venue.id)
  const inUse =
    sessions.some((row) => row.venueId === venue.id) ||
    groups.some((row) => row.slots.some((slot) => slot.venueId === venue.id)) ||
    competitions.some((row) => row.venueId === venue.id) ||
    bookings.some(holdsCourt)

  return (
    <>
      <MoreMenu testId="venue-more">
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.venue.action' })}
          testId="venue-delete"
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.venue.title' }, { name: venue.name })}
        description={intl.formatMessage({ id: 'delete.venue.description' })}
        blocked={inUse ? intl.formatMessage({ id: 'delete.venue.inUse' }) : undefined}
        confirm={intl.formatMessage({ id: 'delete.venue.action' })}
        testId="venue-delete-dialog"
        onConfirm={async () => {
          const deleted = await deleteVenue({ venueId: venue.id })
          if (deleted) void navigate({ to: '/app' })
          return deleted
        }}
      />
    </>
  )
}
