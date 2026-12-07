import {
  BookingId,
  BookingSeriesId,
  CourtId,
  Instant,
  RateId,
  SlotId,
  StaffId,
  VenueChangeId,
  VenueId,
  VenueMediaId,
  type Amenity,
  type BookingPurpose,
  type ClubId,
  type Court,
  type CourtRate,
  type GeoPoint,
  type GroupId,
  type MediaSource,
  type OpeningHours,
  type PlayerId,
  type UsualSlot,
  type VenueContact,
  type VenueStaff,
} from '@repo/domain'
import { newId } from './clock'
import { send } from './send'

/*
 * Where and when a group usually plays, and the venues themselves. Venues are
 * shared by every group that plays there, so each edit is logged on the
 * server with who made it.
 */

/* ------------------------------- Usual days -------------------------------- */

export function newSlotId(): SlotId {
  return SlotId.parse(newId())
}

/** Add a usual day or change one. */
export function setGroupSlot(input: { groupId: GroupId; slot: UsualSlot }): Promise<boolean> {
  return send('setGroupSlot', input)
}

export function removeGroupSlot(input: { groupId: GroupId; slotId: SlotId }): Promise<boolean> {
  return send('removeGroupSlot', input)
}

export function setMainSlot(input: { groupId: GroupId; slotId: SlotId }): Promise<boolean> {
  return send('setMainSlot', input)
}

/* --------------------------------- Venues ---------------------------------- */

function changeId(): VenueChangeId {
  return VenueChangeId.parse(newId())
}

export function newCourtId(): CourtId {
  return CourtId.parse(newId())
}

/**
 * Once in the app, another group may already have picked it. Deleting it (`deleteVenue`) is confirmed, and refused while anything uses it.
 */
export async function createVenue(input: {
  name: string
  neighborhood: string
  city: string
  address?: string
  /** The first is the one the venue is picked with. */
  courts: readonly [Court, ...Court[]]
  location?: GeoPoint
}): Promise<{ venueId: VenueId; courtId: CourtId } | undefined> {
  const venueId = VenueId.parse(newId())
  const applied = await send('createVenue', {
    ...input,
    courts: [...input.courts],
    venueId,
    changeId: changeId(),
  })
  return applied ? { venueId, courtId: input.courts[0].id } : undefined
}

type VenueEdit = {
  name?: string
  neighborhood?: string
  city?: string
  /** `null` clears it. */
  address?: string | null
  hours?: OpeningHours
  amenities?: Amenity[]
  contact?: VenueContact
  /** The pin on the map. `null` takes it off. */
  location?: GeoPoint | null
}

/** Only the fields given change. Each write is one more line in the venue's log. */
export function editVenue(input: { venueId: VenueId } & VenueEdit): Promise<boolean> {
  return send('editVenue', { ...input, changeId: changeId() })
}

/** Add a court or change one. */
export function setCourt(input: { venueId: VenueId; court: Court }): Promise<boolean> {
  return send('setCourt', { ...input, changeId: changeId() })
}

/** Refused by the server while anything plays on it. */
export function removeCourt(input: { venueId: VenueId; courtId: CourtId }): Promise<boolean> {
  return send('removeCourt', { ...input, changeId: changeId() })
}

/* ---------------------------- People and prices ----------------------------- */

export function newStaffId(): StaffId {
  return StaffId.parse(newId())
}

export function newRateId(): RateId {
  return RateId.parse(newId())
}

/** Add someone who works at the venue, or change them. */
export function setVenueStaff(input: { venueId: VenueId; staff: VenueStaff }): Promise<boolean> {
  return send('setVenueStaff', { ...input, changeId: changeId() })
}

export function removeVenueStaff(input: { venueId: VenueId; staffId: StaffId }): Promise<boolean> {
  return send('removeVenueStaff', { ...input, changeId: changeId() })
}

/**
 * Add a line to the price list or change one. A setting, like a group's caixa
 * rules: it prices what is asked for from now on and changes no booking
 * already made.
 */
export function setCourtRate(input: { venueId: VenueId; rate: CourtRate }): Promise<boolean> {
  return send('setCourtRate', { ...input, changeId: changeId() })
}

export function removeCourtRate(input: { venueId: VenueId; rateId: RateId }): Promise<boolean> {
  return send('removeCourtRate', { ...input, changeId: changeId() })
}

/** Who manages a club is trust, a statement others act on: confirmed first. */
export function addClubManager(input: { clubId: ClubId; playerId: PlayerId }): Promise<boolean> {
  return send('addClubManager', input)
}

export function removeClubManager(input: { clubId: ClubId; playerId: PlayerId }): Promise<boolean> {
  return send('removeClubManager', input)
}

/* -------------------------------- Bookings --------------------------------- */

/*
 * Never in the history: a booking is in the venue's hands as soon as it is
 * asked for, and it carries a price. It is taken back by cancelling it, which
 * the venue sees.
 */

/**
 * Hold a court for each span: one, or the same hour week after week. Resolves
 * to whether all of them were taken; none is when any is refused.
 */
export function requestBooking(input: {
  venueId: VenueId
  courtId: CourtId
  /** Absent: the venue's own hold. */
  groupId?: GroupId
  purpose: BookingPurpose
  spans: readonly { start: number; end: number }[]
}): Promise<boolean> {
  const { spans, ...rest } = input
  return send('requestBooking', {
    ...rest,
    ...(spans.length > 1 ? { seriesId: BookingSeriesId.parse(newId()) } : {}),
    spans: spans.map((span) => ({
      bookingId: BookingId.parse(newId()),
      startsAt: Instant.parse(new Date(span.start).toISOString()),
      endsAt: Instant.parse(new Date(span.end).toISOString()),
    })),
  })
}

export function decideBooking(input: {
  bookingId: BookingId
  decision: 'confirmed' | 'declined'
}): Promise<boolean> {
  return send('decideBooking', input)
}

export function cancelBooking(input: {
  bookingId: BookingId
  /** Also the later ones of its weekly repeat. */
  following: boolean
}): Promise<boolean> {
  return send('cancelBooking', input)
}

/* ------------------------------ A venue's media ----------------------------- */

/** Put an uploaded file on the venue's page. */
export async function addVenueMedia(input: {
  venueId: VenueId
  courtId?: CourtId
  source: MediaSource
  caption?: string
}): Promise<VenueMediaId | undefined> {
  const mediaId = VenueMediaId.parse(newId())
  return (await send('addVenueMedia', { ...input, mediaId })) ? mediaId : undefined
}

/** Which court it shows and what it says. `null` clears either. */
export function editVenueMedia(input: {
  mediaId: VenueMediaId
  courtId?: CourtId | null
  caption?: string | null
}): Promise<boolean> {
  return send('editVenueMedia', input)
}

/** Take it down. */
export function removeVenueMedia(input: { mediaId: VenueMediaId }): Promise<boolean> {
  return send('removeVenueMedia', input)
}
