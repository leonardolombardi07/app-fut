import { VenueId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'

/*
 * Everything under one venue: an app of its own, with its page, its agenda,
 * its courts and prices, its people and its photos. Parses the id once for
 * all its areas.
 */
export const Route = createFileRoute('/app/campo/$venueId')({
  params: { parse: (raw) => ({ venueId: VenueId.parse(raw.venueId) }) },
  head: () => pageHead({ description: 'meta.venue.description' }),
  component: Outlet,
})
