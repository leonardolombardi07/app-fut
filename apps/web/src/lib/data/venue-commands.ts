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
  type Venue,
  type VenueContact,
  type VenueMedia,
  type VenueStaff,
} from '@repo/domain'
import { newId } from './clock'
import { collections } from './collections'
import { remember } from './history'
import { reversible, send } from './send'

/*
 * Where and when a group usually plays, and the venues themselves. Venues are
 * shared by every group that plays there, so each edit is logged on the
 * server with who made it, and an undo is refused once someone else changed
 * the same thing (the usual compare in `reversible`).
 */

/* ------------------------------- Usual days -------------------------------- */

export function newSlotId(): SlotId {
  return SlotId.parse(newId())
}

function slotOf(groupId: GroupId, slotId: SlotId): UsualSlot | null | undefined {
  const group = collections().groups.get(groupId)
  if (!group) return undefined
  return group.slots.find((slot) => slot.id === slotId) ?? null
}

function writeSlot(groupId: GroupId, slotId: SlotId, slot: UsualSlot | null): Promise<boolean> {
  return slot === null
    ? send('removeGroupSlot', { groupId, slotId })
    : send('setGroupSlot', { groupId, slot })
}

/** Add a usual day or change one. Undo puts the old one back, or removes the new one. */
export function setGroupSlot(input: { groupId: GroupId; slot: UsualSlot }): Promise<boolean> {
  const { groupId, slot } = input
  return reversible<UsualSlot | null>({
    label: { id: 'change.usualDay' },
    read: () => slotOf(groupId, slot.id),
    write: (value) => writeSlot(groupId, slot.id, value),
    next: slot,
  })
}

/** Undo adds it back, at the end of the list. */
export function removeGroupSlot(input: { groupId: GroupId; slotId: SlotId }): Promise<boolean> {
  const { groupId, slotId } = input
  return reversible<UsualSlot | null>({
    label: { id: 'change.usualDay' },
    read: () => slotOf(groupId, slotId),
    write: (value) => writeSlot(groupId, slotId, value),
    next: null,
    announce: true,
  })
}

export function setMainSlot(input: { groupId: GroupId; slotId: SlotId }): Promise<boolean> {
  const { groupId } = input
  return reversible<SlotId>({
    label: { id: 'change.usualDay' },
    read: () => collections().groups.get(groupId)?.slots[0].id,
    write: (slotId) => send('setMainSlot', { groupId, slotId }),
    next: input.slotId,
  })
}

/* --------------------------------- Venues ---------------------------------- */

function changeId(): VenueChangeId {
  return VenueChangeId.parse(newId())
}

export function newCourtId(): CourtId {
  return CourtId.parse(newId())
}

/**
 * Not undoable: once in the app, another group may already have picked it.
 * Deleting it (`deleteVenue`) is confirmed, and refused while anything uses it.
 */
export async function createVenue(input: {
  name: string
  neighborhood: string
  city: string
  address?: string
  court: Omit<Court, 'id'>
}): Promise<VenueId | undefined> {
  const venueId = VenueId.parse(newId())
  const applied = await send('createVenue', {
    ...input,
    venueId,
    changeId: changeId(),
    court: { ...input.court, id: newCourtId() },
  })
  return applied ? venueId : undefined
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

/** What the venue has now for the fields an edit sends, so undo puts back only those. */
function currentFields(venue: Venue, edit: VenueEdit): VenueEdit {
  return {
    ...(edit.name === undefined ? {} : { name: venue.name }),
    ...(edit.neighborhood === undefined ? {} : { neighborhood: venue.neighborhood }),
    ...(edit.city === undefined ? {} : { city: venue.city }),
    ...(edit.address === undefined ? {} : { address: venue.address ?? null }),
    ...(edit.hours === undefined ? {} : { hours: venue.hours }),
    ...(edit.amenities === undefined ? {} : { amenities: venue.amenities }),
    ...(edit.contact === undefined ? {} : { contact: venue.contact }),
    ...(edit.location === undefined ? {} : { location: venue.location ?? null }),
  }
}

/** Only the fields given change. Each write, undo included, is one more line in the venue's log. */
export function editVenue(input: { venueId: VenueId } & VenueEdit): Promise<boolean> {
  const { venueId, ...next } = input
  return reversible<VenueEdit>({
    label: { id: 'change.venue' },
    read() {
      const venue = collections().venues.get(venueId)
      return venue && currentFields(venue, next)
    },
    write: (value) => send('editVenue', { venueId, changeId: changeId(), ...value }),
    next,
  })
}

function courtOf(venueId: VenueId, courtId: CourtId): Court | null | undefined {
  const venue = collections().venues.get(venueId)
  if (!venue) return undefined
  return venue.courts.find((court) => court.id === courtId) ?? null
}

function writeCourt(venueId: VenueId, courtId: CourtId, court: Court | null): Promise<boolean> {
  return court === null
    ? send('removeCourt', { venueId, courtId, changeId: changeId() })
    : send('setCourt', { venueId, court, changeId: changeId() })
}

/** Add a court or change one. */
export function setCourt(input: { venueId: VenueId; court: Court }): Promise<boolean> {
  const { venueId, court } = input
  return reversible<Court | null>({
    label: { id: 'change.court' },
    read: () => courtOf(venueId, court.id),
    write: (value) => writeCourt(venueId, court.id, value),
    next: court,
  })
}

/** Refused by the server while anything plays on it. Undo adds it back. */
export function removeCourt(input: { venueId: VenueId; courtId: CourtId }): Promise<boolean> {
  const { venueId, courtId } = input
  return reversible<Court | null>({
    label: { id: 'change.court' },
    read: () => courtOf(venueId, courtId),
    write: (value) => writeCourt(venueId, courtId, value),
    next: null,
    announce: true,
  })
}

/* ---------------------------- People and prices ----------------------------- */

export function newStaffId(): StaffId {
  return StaffId.parse(newId())
}

export function newRateId(): RateId {
  return RateId.parse(newId())
}

function staffOf(venueId: VenueId, staffId: StaffId): VenueStaff | null | undefined {
  const venue = collections().venues.get(venueId)
  if (!venue) return undefined
  return venue.staff.find((row) => row.id === staffId) ?? null
}

function writeStaff(venueId: VenueId, staffId: StaffId, staff: VenueStaff | null) {
  return staff === null
    ? send('removeVenueStaff', { venueId, staffId, changeId: changeId() })
    : send('setVenueStaff', { venueId, staff, changeId: changeId() })
}

/** Add someone who works at the venue, or change them. */
export function setVenueStaff(input: { venueId: VenueId; staff: VenueStaff }): Promise<boolean> {
  const { venueId, staff } = input
  return reversible<VenueStaff | null>({
    label: { id: 'change.staff' },
    read: () => staffOf(venueId, staff.id),
    write: (value) => writeStaff(venueId, staff.id, value),
    next: staff,
  })
}

export function removeVenueStaff(input: { venueId: VenueId; staffId: StaffId }): Promise<boolean> {
  const { venueId, staffId } = input
  return reversible<VenueStaff | null>({
    label: { id: 'change.staff' },
    read: () => staffOf(venueId, staffId),
    write: (value) => writeStaff(venueId, staffId, value),
    next: null,
    announce: true,
  })
}

function rateOf(venueId: VenueId, rateId: RateId): CourtRate | null | undefined {
  const venue = collections().venues.get(venueId)
  if (!venue) return undefined
  return venue.rates.find((row) => row.id === rateId) ?? null
}

function writeRate(venueId: VenueId, rateId: RateId, rate: CourtRate | null) {
  return rate === null
    ? send('removeCourtRate', { venueId, rateId, changeId: changeId() })
    : send('setCourtRate', { venueId, rate, changeId: changeId() })
}

/**
 * Add a line to the price list or change one. A setting, like a group's caixa
 * rules, so it can be undone: it prices what is asked for from now on and
 * changes no booking already made.
 */
export function setCourtRate(input: { venueId: VenueId; rate: CourtRate }): Promise<boolean> {
  const { venueId, rate } = input
  return reversible<CourtRate | null>({
    label: { id: 'change.rate' },
    read: () => rateOf(venueId, rate.id),
    write: (value) => writeRate(venueId, rate.id, value),
    next: rate,
  })
}

export function removeCourtRate(input: { venueId: VenueId; rateId: RateId }): Promise<boolean> {
  const { venueId, rateId } = input
  return reversible<CourtRate | null>({
    label: { id: 'change.rate' },
    read: () => rateOf(venueId, rateId),
    write: (value) => writeRate(venueId, rateId, value),
    next: null,
    announce: true,
  })
}

/**
 * Not undoable: who manages a club is trust, a statement others act on
 * (architecture.md section 19).
 */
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

function shown(mediaId: VenueMediaId): boolean | undefined {
  const media = collections().venueMedia.get(mediaId)
  return media && media.removedAt === undefined
}

function show(mediaId: VenueMediaId, value: boolean): Promise<boolean> {
  return send(value ? 'restoreVenueMedia' : 'removeVenueMedia', { mediaId })
}

/** Put an uploaded file on the venue's page. Undone by taking it down. */
export async function addVenueMedia(input: {
  venueId: VenueId
  courtId?: CourtId
  source: MediaSource
  caption?: string
}): Promise<VenueMediaId | undefined> {
  const mediaId = VenueMediaId.parse(newId())
  if (!(await send('addVenueMedia', { ...input, mediaId }))) return undefined
  remember({
    label: { id: 'change.venueMedia' },
    undo: () => show(mediaId, false),
    redo: () => show(mediaId, true),
  })
  return mediaId
}

/** Which court it shows and what it says. `null` clears either. */
export function editVenueMedia(input: {
  mediaId: VenueMediaId
  courtId?: CourtId | null
  caption?: string | null
}): Promise<boolean> {
  const { mediaId, ...next } = input
  type Fields = { courtId?: CourtId | null; caption?: string | null }
  function current(media: VenueMedia): Fields {
    return {
      ...(next.courtId === undefined ? {} : { courtId: media.courtId ?? null }),
      ...(next.caption === undefined ? {} : { caption: media.caption ?? null }),
    }
  }
  return reversible<Fields>({
    label: { id: 'change.venueMedia' },
    read() {
      const media = collections().venueMedia.get(mediaId)
      return media && current(media)
    },
    write: (value) => send('editVenueMedia', { mediaId, ...value }),
    next,
  })
}

/** Take it down. Kept, so undo puts it back. */
export function removeVenueMedia(input: { mediaId: VenueMediaId }): Promise<boolean> {
  const { mediaId } = input
  return reversible<boolean>({
    label: { id: 'change.venueMedia' },
    read: () => shown(mediaId),
    write: (value) => show(mediaId, value),
    next: false,
    announce: true,
  })
}
