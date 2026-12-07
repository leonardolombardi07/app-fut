import { GeoPoint } from '@repo/domain'
import { z } from 'zod'

/*
 * Turning an address into a point on the map, and a point back into an
 * address. For now the browser asks OpenStreetMap's public Nominatim
 * (architecture.md section 21, "Where a venue is"), the same data the map's
 * tiles are drawn from. Its usage policy holds here: at most one request a
 * second from this page, results kept and reused, no search while typing
 * (a search is asked for when a field is left, on Enter or by a button), and
 * the attribution shown under the results. Only the address text typed is
 * sent, never anything about the person or their group. The real backend
 * replaces this module with its own endpoint; the screens see only
 * `searchAddress` and `addressAt`.
 */

const base = 'https://nominatim.openstreetmap.org'
/** Asked for at most once a second, as the policy says. */
const spacingMs = 1100
/** A service that does not answer in this time is treated as absent. */
const timeoutMs = 6000

/** An address found: where it is and what it is called, as far as the service knows. */
export type FoundAddress = {
  key: string
  /** The whole line, for the list. */
  label: string
  point: GeoPoint
  /** Street and number, when it is a street. */
  street?: string
  neighborhood?: string
  city?: string
}

const Address = z
  .object({
    road: z.string().optional(),
    pedestrian: z.string().optional(),
    house_number: z.string().optional(),
    suburb: z.string().optional(),
    neighbourhood: z.string().optional(),
    quarter: z.string().optional(),
    city_district: z.string().optional(),
    city: z.string().optional(),
    town: z.string().optional(),
    village: z.string().optional(),
    municipality: z.string().optional(),
  })
  .partial()

const Place = z.object({
  place_id: z.number(),
  lat: z.coerce.number(),
  lon: z.coerce.number(),
  display_name: z.string(),
  address: Address.optional(),
})
type Place = z.infer<typeof Place>

function foundOf(place: Place): FoundAddress | undefined {
  const point = GeoPoint.safeParse({
    lat: Number(place.lat.toFixed(5)),
    lng: Number(place.lon.toFixed(5)),
  })
  if (!point.success) return undefined
  const address = place.address ?? {}
  const road = address.road ?? address.pedestrian
  const street =
    road === undefined
      ? undefined
      : address.house_number === undefined
        ? road
        : `${road}, ${address.house_number}`
  const neighborhood =
    address.suburb ?? address.neighbourhood ?? address.quarter ?? address.city_district
  const city = address.city ?? address.town ?? address.village ?? address.municipality
  return {
    key: String(place.place_id),
    label: place.display_name,
    point: point.data,
    ...(street === undefined ? {} : { street }),
    ...(neighborhood === undefined ? {} : { neighborhood }),
    ...(city === undefined ? {} : { city }),
  }
}

/* One request at a time, spaced out; a newer question cancels the one waiting. */
let lastAt = 0
let queue: Promise<unknown> = Promise.resolve()
const cache = new Map<string, unknown>()

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) {
      resolve()
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new Error('Geocoder question dropped'))
    })
  })
}

async function ask(path: string, signal: AbortSignal | undefined): Promise<unknown> {
  const cached = cache.get(path)
  if (cached !== undefined) return cached
  const turn = queue.then(async () => {
    await wait(lastAt + spacingMs - Date.now(), signal)
    lastAt = Date.now()
    const response = await fetch(`${base}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.any([
        AbortSignal.timeout(timeoutMs),
        ...(signal === undefined ? [] : [signal]),
      ]),
    })
    if (!response.ok) throw new Error(`Geocoder answered ${String(response.status)}`)
    const body: unknown = await response.json()
    cache.set(path, body)
    return body
  })
  /* A failed or cancelled turn must not stop the ones after it. */
  queue = turn.catch(() => undefined)
  return turn
}

const common = 'format=jsonv2&addressdetails=1&accept-language=pt-BR'

/**
 * The places an address names, the likeliest first, in Brazil. An empty list
 * when nothing matches; `undefined` when the service could not be asked, so
 * the screen falls back to placing the pin by hand.
 */
export async function searchAddress(
  text: string,
  signal?: AbortSignal,
): Promise<FoundAddress[] | undefined> {
  const query = text.trim().replace(/\s+/g, ' ')
  if (query.length < 3) return []
  try {
    const body = await ask(
      `/search?${common}&countrycodes=br&limit=5&q=${encodeURIComponent(query)}`,
      signal,
    )
    const places = z.array(Place).safeParse(body)
    if (!places.success) return undefined
    return places.data.flatMap((place) => foundOf(place) ?? [])
  } catch {
    return undefined
  }
}

/** The address at a point, when the service knows one; else `undefined`. */
export async function addressAt(
  point: GeoPoint,
  signal?: AbortSignal,
): Promise<FoundAddress | undefined> {
  try {
    const body = await ask(
      `/reverse?${common}&zoom=18&lat=${String(point.lat)}&lon=${String(point.lng)}`,
      signal,
    )
    const place = Place.safeParse(body)
    return place.success ? foundOf(place.data) : undefined
  } catch {
    return undefined
  }
}
