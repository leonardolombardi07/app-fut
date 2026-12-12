import { z } from 'zod'
import { GeoPoint, Venue } from './venue'

/*
 * The venue directory (docs/design/data-loading.md section 3: "the directory
 * has no subject"): every venue, readable by anyone signed in, found by its
 * words or near a point, a page at a time. Nobody holds the country's venues,
 * so a screen that chooses a place asks this; a venue a held subject names
 * travels beside that subject instead.
 */

/** Case and accents do not matter: "joao" finds the name with its accent. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** The words of a search, each to be found somewhere: "ra mei" is two needles. */
export function needlesOf(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}

/** Whether every word is in the venue's name, neighbourhood, city or address. */
export function venueMatches(venue: Venue, needles: readonly string[]): boolean {
  if (needles.length === 0) return true
  const text = normalize(
    [venue.name, venue.neighborhood, venue.city, venue.address ?? ''].join(' '),
  )
  return needles.every((needle) => text.includes(needle))
}

/** Kilometres between two points: an equirectangular estimate, exact enough to order a city's venues. */
export function distanceKm(from: GeoPoint, to: GeoPoint): number {
  const radians = Math.PI / 180
  const meanLat = ((from.lat + to.lat) / 2) * radians
  const x = (to.lng - from.lng) * radians * Math.cos(meanLat)
  const y = (to.lat - from.lat) * radians
  return 6371 * Math.sqrt(x * x + y * y)
}

export const venueDirectoryMax = 50

export const VenueDirectoryInput = z.object({
  /** Words to find; none: every venue. */
  text: z.string().trim().max(80).optional(),
  /** Nearest first from here; venues with no pin come after, by name. Without it: by name. */
  near: GeoPoint.optional(),
  limit: z.number().int().min(1).max(venueDirectoryMax).default(20),
  /** A page's `nextCursor`: where the following page starts. */
  cursor: z.string().max(200).optional(),
})
export type VenueDirectoryInput = z.infer<typeof VenueDirectoryInput>

export const VenueDirectoryAnswer = z.object({
  venues: z.array(Venue),
  /** Where the next page starts; null: this was the last. */
  nextCursor: z.string().nullable(),
})
export type VenueDirectoryAnswer = z.infer<typeof VenueDirectoryAnswer>

/*
 * The order is a key per venue: unpinned venues after pinned ones when
 * ordering by distance, then the distance in metres (fixed width), then the
 * name and the id, so the order is total and a page's last key says exactly
 * where the next one starts, whatever was added meanwhile.
 */
function keyOf(venue: Venue, near: GeoPoint | undefined): string {
  const name = `${normalize(venue.name)}\u0000${venue.id}`
  if (near === undefined) return name
  if (venue.location === undefined) return `1\u0000${name}`
  const metres = Math.min(Math.round(distanceKm(near, venue.location) * 1000), 99_999_999)
  return `0\u0000${String(metres).padStart(8, '0')}\u0000${name}`
}

/** A page of the directory: the venues `rows` holds that match, in order, after `cursor`. */
export function venueDirectoryPage(
  rows: readonly Venue[],
  input: VenueDirectoryInput,
): VenueDirectoryAnswer {
  const needles = needlesOf(input.text ?? '')
  const ordered = rows
    .filter((venue) => venueMatches(venue, needles))
    .map((venue) => ({ venue, key: keyOf(venue, input.near) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const after = input.cursor
  const rest = after === undefined ? ordered : ordered.filter((each) => each.key > after)
  const page = rest.slice(0, input.limit)
  const last = page.at(-1)
  return {
    venues: page.map((each) => each.venue),
    nextCursor: rest.length > page.length && last !== undefined ? last.key : null,
  }
}
