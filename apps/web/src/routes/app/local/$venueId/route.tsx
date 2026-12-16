import { VenueId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'

/* Parses the id once for all its areas. */
export const Route = createFileRoute('/app/local/$venueId')({
  params: { parse: (raw) => ({ venueId: VenueId.parse(raw.venueId) }) },
  head: () => pageHead({ description: 'meta.venue.description' }),
  component: Outlet,
})
