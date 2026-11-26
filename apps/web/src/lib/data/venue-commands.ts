import {
  CourtId,
  SlotId,
  VenueChangeId,
  VenueId,
  type Amenity,
  type Court,
  type GroupId,
  type OpeningHours,
  type UsualSlot,
  type Venue,
  type VenueContact,
} from '@repo/domain'
import { newId } from './clock'
import { collections } from './collections'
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
 * Not undoable: once in the app, another group may already have picked it,
 * and there is no deleting a venue.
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
