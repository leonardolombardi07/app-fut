import { z } from 'zod'
import { needlesOf, normalize } from './text-search'
import { VenueId } from './ids'
import { GeoPoint, Venue } from './venue'

/*
 * The venue directory (docs/design/data-loading.md section 3: "the directory
 * has no subject"): every venue, readable by anyone signed in, found by its
 * words or near a point, a page at a time. Nobody holds the country's venues,
 * so a screen that chooses a place asks this; a venue a held subject names
 * travels beside that subject instead.
 */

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
  cursor: z.string().max(400).optional(),
  /**
   * Only these venues: a form's places, picked from the directory and held by
   * no subject yet, looked up by id. The words and the order still apply.
   */
  ids: z.array(VenueId).max(venueDirectoryMax).optional(),
})
export type VenueDirectoryInput = z.infer<typeof VenueDirectoryInput>

export const VenueDirectoryAnswer = z.object({
  venues: z.array(Venue),
  /** Where the next page starts; null: this was the last. */
  nextCursor: z.string().nullable(),
})
export type VenueDirectoryAnswer = z.infer<typeof VenueDirectoryAnswer>

/*
 * The order is a key per venue: when ordering by distance, pinned venues
 * before unpinned ones, then the distance in metres; then the name and the
 * id, so the order is total and a page's last key says exactly where the
 * next one starts, whatever was added meanwhile. The cursor is that key as
 * JSON: printable, so it travels in a query's address too.
 */
const VenueKey = z.tuple([z.number().int(), z.number().int(), z.string(), z.string()])
type VenueKey = z.infer<typeof VenueKey>

function keyOf(venue: Venue, near: GeoPoint | undefined): VenueKey {
  const name = normalize(venue.name)
  if (near === undefined) return [0, 0, name, venue.id]
  if (venue.location === undefined) return [1, 0, name, venue.id]
  return [0, Math.round(distanceKm(near, venue.location) * 1000), name, venue.id]
}

function compare(a: VenueKey, b: VenueKey): number {
  if (a[0] !== b[0]) return a[0] - b[0]
  if (a[1] !== b[1]) return a[1] - b[1]
  if (a[2] !== b[2]) return a[2] < b[2] ? -1 : 1
  if (a[3] !== b[3]) return a[3] < b[3] ? -1 : 1
  return 0
}

/** A page's cursor read back, or undefined: not one this query gave. */
export function venueCursorOf(cursor: string): VenueKey | undefined {
  try {
    const parsed = VenueKey.safeParse(JSON.parse(cursor))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/**
 * A page of the directory: the venues `rows` holds that match, in order,
 * after `after` (a cursor read with `venueCursorOf`).
 */
export function venueDirectoryPage(
  rows: readonly Venue[],
  input: Omit<VenueDirectoryInput, 'cursor'>,
  after: VenueKey | undefined,
): VenueDirectoryAnswer {
  const needles = needlesOf(input.text ?? '')
  const only = input.ids === undefined ? undefined : new Set<string>(input.ids)
  const ordered = rows
    .filter((venue) => only === undefined || only.has(venue.id))
    .filter((venue) => venueMatches(venue, needles))
    .map((venue) => ({ venue, key: keyOf(venue, input.near) }))
    .sort((a, b) => compare(a.key, b.key))
  const rest =
    after === undefined ? ordered : ordered.filter((each) => compare(each.key, after) > 0)
  const page = rest.slice(0, input.limit)
  const last = page.at(-1)
  return {
    venues: page.map((each) => each.venue),
    nextCursor: rest.length > page.length && last !== undefined ? JSON.stringify(last.key) : null,
  }
}
