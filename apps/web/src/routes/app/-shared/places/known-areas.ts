import { type GeoPoint, type Venue } from '@repo/domain'
import { normalize } from '@/lib/search'

/*
 * Nothing in the app turns an address into a point yet (no geocoder: the real
 * backend needs one, see architecture.md section 21). Until then a new venue
 * is placed from what the app already knows: the neighbourhoods and cities of
 * the venues that have a pin. Picking one takes the map there; the pin itself
 * is then put by a tap or a drag.
 */

/** A neighbourhood, or a whole city, with the middle of the pins known there. */
export type KnownArea = {
  key: string
  /** Absent: the whole city. */
  neighborhood?: string
  city: string
  point: GeoPoint
}

function middle(points: readonly GeoPoint[]): GeoPoint {
  const lat = points.reduce((sum, point) => sum + point.lat, 0) / points.length
  const lng = points.reduce((sum, point) => sum + point.lng, 0) / points.length
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) }
}

/** Every neighbourhood and city that has at least one venue with a pin. */
export function knownAreas(venues: readonly Venue[]): KnownArea[] {
  const byArea = new Map<string, { neighborhood?: string; city: string; points: GeoPoint[] }>()
  function add(key: string, area: { neighborhood?: string; city: string }, point: GeoPoint): void {
    const known = byArea.get(key)
    if (known === undefined) byArea.set(key, { ...area, points: [point] })
    else known.points.push(point)
  }
  for (const venue of venues) {
    if (venue.location === undefined) continue
    const city = normalize(venue.city)
    add(`${normalize(venue.neighborhood)}|${city}`, venue, venue.location)
    add(`|${city}`, { city: venue.city }, venue.location)
  }
  return [...byArea].map(([key, area]) => ({
    key,
    ...(area.neighborhood === undefined ? {} : { neighborhood: area.neighborhood }),
    city: area.city,
    point: middle(area.points),
  }))
}

/**
 * The known areas that what was typed points at, the closest first: a
 * neighbourhood typed (or named in the street line) in the city typed, else
 * the city alone.
 */
export function areasFor(
  areas: readonly KnownArea[],
  typed: { neighborhood: string; city: string; address: string },
): KnownArea[] {
  const neighborhood = normalize(typed.neighborhood.trim())
  const city = normalize(typed.city.trim())
  const address = normalize(typed.address)
  const inCity = areas.filter((area) => city === '' || normalize(area.city).startsWith(city))
  const places = inCity.filter((area) => {
    if (area.neighborhood === undefined) return false
    const name = normalize(area.neighborhood)
    return (
      (neighborhood !== '' && name.startsWith(neighborhood)) ||
      (address !== '' && address.includes(name))
    )
  })
  if (places.length > 0) return places
  if (city === '') return []
  return inCity.filter((area) => area.neighborhood === undefined)
}

/** The area a typed neighbourhood names exactly, when there is one. */
export function exactArea(
  areas: readonly KnownArea[],
  typed: { neighborhood: string; city: string },
): KnownArea | undefined {
  const neighborhood = normalize(typed.neighborhood.trim())
  const city = normalize(typed.city.trim())
  if (neighborhood === '') {
    return areas.find((area) => area.neighborhood === undefined && normalize(area.city) === city)
  }
  return areas.find(
    (area) =>
      area.neighborhood !== undefined &&
      normalize(area.neighborhood) === neighborhood &&
      (city === '' || normalize(area.city) === city),
  )
}

/** The one known neighbourhood a street line names, in the city typed. */
export function areaNamedIn(
  areas: readonly KnownArea[],
  typed: { address: string; city: string },
): KnownArea | undefined {
  const address = normalize(typed.address)
  const city = normalize(typed.city.trim())
  const named = areas.filter(
    (area) =>
      area.neighborhood !== undefined &&
      address.includes(normalize(area.neighborhood)) &&
      (city === '' || normalize(area.city) === city),
  )
  return named.length === 1 ? named[0] : undefined
}

/** Metres between two points, near enough for a city. */
function distance(a: GeoPoint, b: GeoPoint): number {
  const metresPerDegree = 111_320
  const dLat = (a.lat - b.lat) * metresPerDegree
  const dLng = (a.lng - b.lng) * metresPerDegree * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}

/** The neighbourhood a pin falls in, when a known one is close enough to say. */
export function areaAt(areas: readonly KnownArea[], point: GeoPoint): KnownArea | undefined {
  let best: { area: KnownArea; metres: number } | undefined
  for (const area of areas) {
    if (area.neighborhood === undefined) continue
    const metres = distance(area.point, point)
    if (metres <= 1500 && (best === undefined || metres < best.metres)) best = { area, metres }
  }
  return best?.area
}
