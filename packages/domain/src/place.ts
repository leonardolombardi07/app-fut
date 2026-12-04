import { z } from 'zod'
import { CourtId, VenueId } from './ids'
import type { Match } from './match'
import type { Court, Venue } from './venue'

/*
 * Where a session or a championship plays, and where each of its matches was
 * (architecture.md section 18, "Places"). The common case costs nothing: the
 * session's own venue and court are its default, kept where they always were
 * (`venueId`, `courtId`), and a match that names no place of its own is at it.
 */

/** Most venues one session or championship plays at. */
export const maxPlaces = 8
/** Most courts listed for one venue. */
export const maxPlaceCourts = 30

/**
 * A venue in use and the courts used there, in order. No courts listed: any of
 * the venue's courts.
 */
export const VenueUse = z.object({
  venueId: VenueId,
  courtIds: z
    .array(CourtId)
    .max(maxPlaceCourts)
    .refine((ids) => new Set(ids).size === ids.length, 'A court is listed once'),
})
export type VenueUse = z.infer<typeof VenueUse>

/** Venues in use, each once. */
export const VenueUses = z
  .array(VenueUse)
  .max(maxPlaces)
  .refine(
    (uses) => new Set(uses.map((use) => use.venueId)).size === uses.length,
    'A venue is listed once',
  )
export type VenueUses = z.infer<typeof VenueUses>

/** Where one match is: a venue and, when known, one of its courts. */
export const MatchPlace = z.object({ venueId: VenueId, courtId: CourtId.optional() })
export type MatchPlace = z.infer<typeof MatchPlace>

/**
 * Every place a session or championship uses, its own venue first. `main` is
 * the default venue (and, for a session, court); `uses` are the extra venues,
 * and may name the main venue to narrow its courts.
 */
export type Places = {
  main: { venueId: VenueId; courtId?: CourtId | undefined } | undefined
  uses: readonly VenueUse[]
}

/** The places in order, the main venue first even when `uses` does not name it. */
export function placeList(places: Places): VenueUse[] {
  const { main, uses } = places
  if (main === undefined) return [...uses]
  const own = uses.find((use) => use.venueId === main.venueId) ?? {
    venueId: main.venueId,
    courtIds: [],
  }
  return [own, ...uses.filter((use) => use !== own)]
}

/** The courts of one venue in use: those listed, or all of them. */
export function courtsInUse(venue: Pick<Venue, 'courts'>, use: VenueUse): Court[] {
  if (use.courtIds.length === 0) return venue.courts
  return use.courtIds.flatMap((id) => venue.courts.find((court) => court.id === id) ?? [])
}

/** Every venue in use with its courts, in order. A venue no longer known is left out. */
export function placeCourts(
  venues: readonly Venue[],
  places: Places,
): { venue: Venue; courts: Court[] }[] {
  return placeList(places).flatMap((use) => {
    const venue = venues.find((row) => row.id === use.venueId)
    return venue === undefined ? [] : [{ venue, courts: courtsInUse(venue, use) }]
  })
}

/** Whether more than one place can be chosen: only then is a match's place worth asking. */
export function hasChoiceOfPlace(venues: readonly Venue[], places: Places): boolean {
  const list = placeCourts(venues, places)
  return list.length > 1 || (list[0]?.courts.length ?? 0) > 1
}

/** The uses as stored: the main venue's entry only when it narrows the courts. */
export function storedUses(places: Places): VenueUse[] {
  return placeList(places).filter(
    (use) => use.venueId !== places.main?.venueId || use.courtIds.length > 0,
  )
}

export function sameUses(a: readonly VenueUse[], b: readonly VenueUse[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (use, index) =>
        use.venueId === b[index]?.venueId &&
        use.courtIds.length === b[index].courtIds.length &&
        use.courtIds.every((id, at) => id === b[index]?.courtIds[at]),
    )
  )
}

export function samePlace(a: MatchPlace | undefined, b: MatchPlace | undefined): boolean {
  return a?.venueId === b?.venueId && a?.courtId === b?.courtId
}

/** A place as one value, without an absent court spelled out. */
export function matchPlaceAt(venueId: VenueId, courtId: CourtId | undefined): MatchPlace {
  return courtId === undefined ? { venueId } : { venueId, courtId }
}

/** The venue a court belongs to. */
export function venueOfCourt(venues: readonly Venue[], courtId: CourtId): Venue | undefined {
  return venues.find((venue) => venue.courts.some((court) => court.id === courtId))
}

/** A session's places: its own venue and court first. */
export function sessionPlaces(session: {
  venueId: VenueId
  courtId?: CourtId | undefined
  places?: readonly VenueUse[] | undefined
}): Places {
  return {
    main: { venueId: session.venueId, courtId: session.courtId },
    uses: session.places ?? [],
  }
}

/** A championship's places: its venue first, when it has one. */
export function competitionPlaces(competition: {
  venueId?: VenueId | undefined
  places?: readonly VenueUse[] | undefined
}): Places {
  return {
    main: competition.venueId === undefined ? undefined : { venueId: competition.venueId },
    uses: competition.places ?? [],
  }
}

/**
 * Where a match was played. A session match names its own place, or is at
 * the session's default. A championship game is at its court's venue, or at
 * the championship's. `undefined`: nobody said where.
 */
export function placeOfMatch(
  match: Match,
  home: { venueId?: VenueId | undefined; courtId?: CourtId | undefined },
  venues: readonly Venue[],
): MatchPlace | undefined {
  const { context } = match
  if (context.kind === 'session') {
    if (context.place !== undefined) return context.place
    return home.venueId === undefined ? undefined : matchPlaceAt(home.venueId, home.courtId)
  }
  if (context.courtId !== undefined) {
    const venueId = venueOfCourt(venues, context.courtId)?.id ?? home.venueId
    return venueId === undefined ? undefined : matchPlaceAt(venueId, context.courtId)
  }
  return home.venueId === undefined ? undefined : { venueId: home.venueId }
}
