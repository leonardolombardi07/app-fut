import { type Venue, type VenueContact } from '@repo/domain'

/* Addresses of other services. Built here, in the web app: the domain has no URL globals. */

/** Google Maps: the place itself when it was picked from Maps, else a search for it. */
export function mapsUrl(
  venue: Pick<Venue, 'name' | 'address' | 'neighborhood' | 'city' | 'placeId'>,
): string {
  const query = [venue.name, venue.address, venue.neighborhood, venue.city]
    .filter((part) => part !== undefined)
    .join(', ')
  const params = new URLSearchParams({ api: '1', query })
  if (venue.placeId !== undefined) params.set('query_place_id', venue.placeId)
  return `https://www.google.com/maps/search/?${params.toString()}`
}

export function whatsappUrl(phone: NonNullable<VenueContact['phone']>): string {
  return `https://wa.me/${phone}`
}

export function phoneUrl(phone: NonNullable<VenueContact['phone']>): string {
  return `tel:+${phone}`
}

export function instagramUrl(handle: NonNullable<VenueContact['instagram']>): string {
  return `https://instagram.com/${handle}`
}
