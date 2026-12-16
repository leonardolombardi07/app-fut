import { personOf } from '../person-player'
/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  type Booking,
  bookingClash,
  type CourtId,
  filesOf,
  holdsCourt,
  Instant,
  isVideoType,
  managesVenue,
  maxRates,
  maxStaff,
  mayCancelBooking,
  mayEditVenue,
  type MediaFileId,
  type PlayerId,
  priceOf,
  sameFileOwner,
  sameWallClock,
  spanProblem,
  type Venue,
  type VenueChangeId,
  type VenueChangeKind,
  type VenueId,
  type VenueMedia,
  type VenueMediaId,
  renamedValue,
  PersonId,
} from '@repo/domain'
import { type Actor } from '../standing'
import {
  allow,
  checkPlace,
  type Context,
  found,
  type Handlers,
  personActing,
  probesOf,
  refuse,
  refuseTakenId,
} from './shared'

/** The groups someone organizes, and the clubs they manage. */
function reachOf(ctx: Context, actor: Actor) {
  return probesOf(ctx).venueReach(actor)
}

/**
 * The venue, if the actor may edit it: a manager of its club once claimed;
 * until then, someone who runs a group that usually plays there (the same
 * rule as the UI's, from the domain).
 */
function editableVenue(ctx: Context, venueId: VenueId): { actor: PlayerId; venue: Venue } {
  const actor = personActing(ctx)
  const venue = found(ctx.db.get('venues', venueId), 'Venue')
  const reach = reachOf(ctx, actor)
  if (!mayEditVenue(venue, PersonId.parse(actor), reach.adminOf, reach.managerOf)) {
    refuse('forbidden', 'Not allowed: venue.edit')
  }
  return { actor, venue }
}

/** A booking of the series from this one on, this one included, that still holds its court. */
function followingOf(ctx: Context, booking: Booking): Booking[] {
  if (booking.seriesId === undefined) return [booking]
  return ctx.db
    .rows('bookings')
    .filter(
      (row) =>
        row.seriesId === booking.seriesId && row.startsAt >= booking.startsAt && holdsCourt(row),
    )
}

/** A venue media item of a venue the actor may edit. */
function editableVenueMedia(ctx: Context, mediaId: VenueMediaId): VenueMedia {
  const media = found(ctx.db.get('venueMedia', mediaId), 'Media')
  editableVenue(ctx, media.venueId)
  return media
}

/** A file uploaded for this venue, of the kind asked, and shown nowhere yet. */
function venueFileOf(
  ctx: Context,
  venueId: VenueId,
  fileId: MediaFileId,
  kind: 'image' | 'video',
): void {
  const file = found(ctx.db.get('mediaFiles', fileId), 'Media file')
  if (!sameFileOwner(file.owner, { kind: 'venue', venueId })) {
    refuse('invalid', 'A file of somewhere else')
  }
  if (isVideoType(file.contentType) !== (kind === 'video')) refuse('invalid', `Not a ${kind}`)
  const taken = ctx.db.rows('venueMedia').some((row) => filesOf(row.source).includes(fileId))
  if (taken) refuse('conflict', 'This file is already shown', { id: 'alreadySaved' })
}

/** Venues are shared, so every edit says who made it. Append-only. */
function logVenueChange(
  ctx: Context,
  change: {
    changeId: VenueChangeId
    venueId: VenueId
    by: PlayerId
    kind: VenueChangeKind
    courtId?: CourtId
  },
): void {
  ctx.db.put('venueChanges', {
    id: change.changeId,
    venueId: change.venueId,
    by: change.by,
    at: ctx.now,
    kind: change.kind,
    ...(change.courtId === undefined ? {} : { courtId: change.courtId }),
  })
}

/**
 * Bookings are not real yet (no venue answers outside the app, nothing is
 * paid), so where the area is closed nothing new holds a court (C24.11).
 * Cancelling and declining stay open: a stored booking never traps a venue.
 */
function bookingsOpen(ctx: Context): void {
  if (!ctx.open.bookings) refuse('unavailable', 'Court bookings are not open yet')
}

/** Who added the venue, or who may edit it now. */
function mayDeleteVenue(ctx: Context, venue: Venue, actor: PlayerId): boolean {
  const added = ctx.db
    .rows('venueChanges')
    .some(
      (change) => change.venueId === venue.id && change.kind === 'created' && change.by === actor,
    )
  if (added) return true
  const reach = reachOf(ctx, actor)
  return mayEditVenue(venue, PersonId.parse(actor), reach.adminOf, reach.managerOf)
}

/** Whether anything still in sight points at the venue (`venue-use.ts`, the `venueAgenda` query's rule too). */
function venueInUse(ctx: Context, venueId: VenueId): boolean {
  return probesOf(ctx).venueInUse(venueId)
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
/**
 * The manager a command names: a Person (C30.15), or, as older builds name
 * them, a Player, which stands for the Person behind it.
 */
function managerNamed(
  ctx: Context,
  input: { personId?: PersonId | undefined; playerId?: string | undefined },
): PersonId {
  if (input.personId !== undefined) return found(personOf(ctx.db, input.personId), 'Person').id
  const player = found(ctx.db.get('players', renamedValue(undefined, input.playerId)), 'Player')
  return PersonId.parse(player.personId ?? player.id)
}

export const venuesHandlers = {
  createVenue(ctx, input) {
    const actor = personActing(ctx)
    if (ctx.db.get('venues', input.venueId))
      refuse('conflict', 'Venue exists', { id: 'alreadySaved' })
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    ctx.db.put('venues', {
      id: input.venueId,
      name: input.name,
      neighborhood: input.neighborhood,
      city: input.city,
      ...(input.address === undefined ? {} : { address: input.address }),
      timeZone: 'America/Sao_Paulo',
      courts: input.courts,
      hours: [],
      amenities: [],
      contact: {},
      claim: { kind: 'unclaimed' },
      addedBy: PersonId.parse(actor),
      staff: [],
      rates: [],
      ...(input.location === undefined ? {} : { location: input.location }),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'created' })
  },
  editVenue(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const next: Venue = { ...venue }
    if (input.name !== undefined) next.name = input.name
    if (input.neighborhood !== undefined) next.neighborhood = input.neighborhood
    if (input.city !== undefined) next.city = input.city
    if (input.address === null) delete next.address
    else if (input.address !== undefined) next.address = input.address
    if (input.hours !== undefined) {
      next.hours = [...input.hours].sort((a, b) => a.weekday - b.weekday)
    }
    if (input.amenities !== undefined) next.amenities = [...new Set(input.amenities)]
    if (input.contact !== undefined) next.contact = input.contact
    if (input.location === null) delete next.location
    else if (input.location !== undefined) next.location = input.location
    ctx.db.put('venues', next)
    const kind: VenueChangeKind =
      input.location !== undefined
        ? 'location'
        : input.hours !== undefined
          ? 'hours'
          : input.amenities !== undefined
            ? 'amenities'
            : input.contact !== undefined
              ? 'contact'
              : 'details'
    logVenueChange(ctx, { ...input, by: actor, kind })
  },
  setVenueTimeZone(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const was = venue.timeZone
    ctx.db.put('venues', { ...venue, timeZone: input.timeZone })
    /* Logged with the details: a kind of its own would be a new stored value an older build drops. */
    logVenueChange(ctx, { ...input, by: actor, kind: 'details' })
    if (was === input.timeZone) return
    /*
     * The venue's own holds still ahead were set for a day and time on its
     * clock: they keep them on the new one. What a group asked for keeps its
     * instant, as the group's days do; it sits in that group too, which this
     * command does not reach (C30.5). A price stays as it was asked: nothing
     * here moves money.
     */
    const now = Date.parse(ctx.now)
    for (const booking of ctx.db.rows('bookings')) {
      if (booking.venueId !== venue.id || booking.groupId !== undefined) continue
      const startsAt = Date.parse(booking.startsAt)
      if (startsAt <= now) continue
      const moved = sameWallClock(startsAt, was, input.timeZone)
      const shift = moved - startsAt
      ctx.db.put('bookings', {
        ...booking,
        startsAt: Instant.parse(new Date(moved).toISOString()),
        endsAt: Instant.parse(new Date(Date.parse(booking.endsAt) + shift).toISOString()),
      })
    }
  },
  setCourt(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const known = venue.courts.some((court) => court.id === input.court.id)
    const courts = known
      ? venue.courts.map((court) => (court.id === input.court.id ? input.court : court))
      : [...venue.courts, input.court]
    ctx.db.put('venues', { ...venue, courts })
    logVenueChange(ctx, { ...input, by: actor, kind: 'court', courtId: input.court.id })
  },
  removeCourt(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.courts.find((court) => court.id === input.courtId),
      'Court',
    )
    if (venue.courts.length === 1)
      refuse('conflict', 'A venue keeps at least one court', { id: 'lastOne', subject: 'venue' })
    /* A court that something points at stays: its sessions and games would lose their place. */
    if (probesOf(ctx).courtInUse(input.courtId))
      refuse('conflict', 'This court is in use', { id: 'stillUsed', subject: 'court' })
    const held = ctx.db
      .rows('bookings')
      .some((booking) => booking.courtId === input.courtId && holdsCourt(booking))
    if (held) refuse('conflict', 'This court is booked', { id: 'stillUsed', subject: 'court' })
    /* Its prices would price nothing, and adding the court again would not bring them back. */
    if (venue.rates.some((rate) => rate.courtId === input.courtId)) {
      refuse('conflict', 'This court has prices of its own', { id: 'stillUsed', subject: 'court' })
    }
    ctx.db.put('venues', {
      ...venue,
      courts: venue.courts.filter((court) => court.id !== input.courtId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'courtRemoved' })
  },
  setVenueStaff(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const known = venue.staff.some((row) => row.id === input.staff.id)
    if (!known && venue.staff.length >= maxStaff)
      refuse('conflict', 'Too many people', { id: 'full' })
    const staff = known
      ? venue.staff.map((row) => (row.id === input.staff.id ? input.staff : row))
      : [...venue.staff, input.staff]
    ctx.db.put('venues', { ...venue, staff })
    logVenueChange(ctx, { ...input, by: actor, kind: 'staff' })
  },
  removeVenueStaff(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.staff.find((row) => row.id === input.staffId),
      'Staff',
    )
    ctx.db.put('venues', {
      ...venue,
      staff: venue.staff.filter((row) => row.id !== input.staffId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'staff' })
  },
  setCourtRate(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const { rate } = input
    if (rate.courtId !== undefined && !venue.courts.some((court) => court.id === rate.courtId)) {
      refuse('invalid', 'Not a court of this venue')
    }
    const known = venue.rates.some((row) => row.id === rate.id)
    if (!known && venue.rates.length >= maxRates)
      refuse('conflict', 'Too many prices', { id: 'full' })
    const rates = known
      ? venue.rates.map((row) => (row.id === rate.id ? rate : row))
      : [...venue.rates, rate]
    ctx.db.put('venues', { ...venue, rates })
    logVenueChange(ctx, { ...input, by: actor, kind: 'pricing' })
  },
  removeCourtRate(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.rates.find((row) => row.id === input.rateId),
      'Rate',
    )
    ctx.db.put('venues', {
      ...venue,
      rates: venue.rates.filter((row) => row.id !== input.rateId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'pricing' })
  },
  addClubManager(ctx, input) {
    const actor = personActing(ctx)
    const club = found(ctx.db.get('clubs', input.clubId), 'Club')
    if (!club.managers.includes(PersonId.parse(actor))) {
      refuse('forbidden', 'Not a manager of this club')
    }
    const manager = managerNamed(ctx, input)
    if (club.managers.includes(manager)) return
    ctx.db.put('clubs', { ...club, managers: [...club.managers, manager] })
  },
  removeClubManager(ctx, input) {
    const actor = personActing(ctx)
    const club = found(ctx.db.get('clubs', input.clubId), 'Club')
    if (!club.managers.includes(PersonId.parse(actor))) {
      refuse('forbidden', 'Not a manager of this club')
    }
    const leaving = renamedValue(input.personId, input.playerId)
    /* Named by older builds as a Player: the Person behind it is who manages. */
    const manager = ctx.db.get('players', leaving)?.personId ?? PersonId.parse(leaving)
    const [first, ...others] = club.managers.filter((id) => id !== manager)
    if (first === undefined)
      refuse('conflict', 'A club keeps at least one manager', { id: 'lastOne', subject: 'manager' })
    ctx.db.put('clubs', { ...club, managers: [first, ...others] })
  },
  requestBooking(ctx, input) {
    const actor = personActing(ctx)
    bookingsOpen(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    checkPlace(ctx, input.venueId, input.courtId)
    const manages = managesVenue(venue, reachOf(ctx, actor).managerOf)
    const { purpose, groupId } = input
    if (groupId === undefined) {
      /* A hold with no group is the venue's own. */
      if (!manages) refuse('forbidden', 'Only the venue holds a court for itself')
      if (purpose.kind !== 'other')
        refuse('invalid', 'A hold of the venue is for nothing of a group')
    } else {
      allow(ctx, groupId, 'session.manage')
      if (purpose.kind === 'session') {
        const session = found(ctx.db.get('sessions', purpose.sessionId), 'Session')
        if (session.groupId !== groupId) refuse('invalid', 'A pelada of another group')
      }
      if (purpose.kind === 'competition') {
        const competition = found(ctx.db.get('competitions', purpose.competitionId), 'Competition')
        if (competition.groupId !== groupId) refuse('invalid', 'A championship of another group')
      }
    }
    const taken: Booking[] = [...ctx.db.rows('bookings')]
    for (const span of input.spans) {
      const start = Date.parse(span.startsAt)
      const end = Date.parse(span.endsAt)
      if (ctx.db.get('bookings', span.bookingId))
        refuse('conflict', 'This booking id is taken', { id: 'alreadySaved' })
      if (spanProblem(start, end) !== undefined) refuse('invalid', 'Not a span a court is held for')
      if (bookingClash(taken, { courtId: input.courtId, start, end })) {
        refuse('conflict', 'The court is taken then', { id: 'inUse', subject: 'court' })
      }
      /* Nobody answers at an unclaimed venue, and a manager needs no answer. */
      const stands = venue.claim.kind === 'unclaimed' || manages
      const booking: Booking = {
        id: span.bookingId,
        venueId: venue.id,
        courtId: input.courtId,
        startsAt: span.startsAt,
        endsAt: span.endsAt,
        ...(groupId === undefined ? {} : { groupId }),
        purpose,
        status: stands ? 'confirmed' : 'requested',
        price: priceOf(venue, input.courtId, start, end),
        ...(input.seriesId === undefined ? {} : { seriesId: input.seriesId }),
        requestedBy: actor,
        requestedAt: ctx.now,
        ...(stands && manages ? { decidedBy: actor, decidedAt: ctx.now } : {}),
      }
      taken.push(booking)
    }
    for (const booking of taken.slice(-input.spans.length)) ctx.db.put('bookings', booking)
  },
  decideBooking(ctx, input) {
    const actor = personActing(ctx)
    const booking = found(ctx.db.get('bookings', input.bookingId), 'Booking')
    const venue = found(ctx.db.get('venues', booking.venueId), 'Venue')
    if (!managesVenue(venue, reachOf(ctx, actor).managerOf)) {
      refuse('forbidden', 'Only the venue answers a booking')
    }
    if (booking.status !== 'requested')
      refuse('conflict', 'This booking was already answered', {
        id: 'alreadyDone',
        subject: 'booking',
      })
    /* A no gives the court back, so a request never holds a venue while the area is closed. */
    if (input.decision === 'confirmed') bookingsOpen(ctx)
    ctx.db.put('bookings', {
      ...booking,
      status: input.decision,
      decidedBy: actor,
      decidedAt: ctx.now,
    })
  },
  cancelBooking(ctx, input) {
    const actor = personActing(ctx)
    const booking = found(ctx.db.get('bookings', input.bookingId), 'Booking')
    const venue = found(ctx.db.get('venues', booking.venueId), 'Venue')
    const reach = reachOf(ctx, actor)
    const allowed = mayCancelBooking(booking, {
      playerId: actor,
      manages: managesVenue(venue, reach.managerOf),
      adminOf: reach.adminOf.map((group) => group.id),
    })
    if (!allowed) refuse('forbidden', 'Not your booking to cancel')
    for (const row of input.following ? followingOf(ctx, booking) : [booking]) {
      ctx.db.put('bookings', { ...row, status: 'cancelled', decidedBy: actor, decidedAt: ctx.now })
    }
  },
  addVenueMedia(ctx, input) {
    const { actor } = editableVenue(ctx, input.venueId)
    if (ctx.db.get('venueMedia', input.mediaId))
      refuse('conflict', 'This media id is taken', { id: 'alreadySaved' })
    checkPlace(ctx, input.venueId, input.courtId)
    venueFileOf(ctx, input.venueId, input.source.fileId, input.source.kind)
    if (input.source.kind === 'video') {
      venueFileOf(ctx, input.venueId, input.source.posterId, 'image')
    }
    const { mediaId, ...rest } = input
    ctx.db.put('venueMedia', {
      ...rest,
      id: mediaId,
      addedBy: PersonId.parse(actor),
      addedAt: ctx.now,
    })
  },
  editVenueMedia(ctx, input) {
    const media = editableVenueMedia(ctx, input.mediaId)
    const next: VenueMedia = { ...media }
    if (input.courtId === null) delete next.courtId
    else if (input.courtId !== undefined) {
      checkPlace(ctx, media.venueId, input.courtId)
      next.courtId = input.courtId
    }
    if (input.caption === null) delete next.caption
    else if (input.caption !== undefined) next.caption = input.caption
    ctx.db.put('venueMedia', next)
  },
  removeVenueMedia(ctx, input) {
    const media = editableVenueMedia(ctx, input.mediaId)
    if (media.removedAt === undefined) ctx.db.put('venueMedia', { ...media, removedAt: ctx.now })
  },
  restoreVenueMedia(ctx, input) {
    const media = { ...editableVenueMedia(ctx, input.mediaId) }
    delete media.removedAt
    ctx.db.put('venueMedia', media)
  },
  deleteVenue(ctx, input) {
    const actor = personActing(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    if (!mayDeleteVenue(ctx, venue, actor)) refuse('forbidden', 'Not allowed to delete this venue')
    if (venueInUse(ctx, venue.id))
      refuse('conflict', 'This venue is in use', { id: 'stillUsed', subject: 'venue' })
    ctx.db.markDeleted({ kind: 'venue', id: venue.id, by: actor, at: ctx.now })
  },
  restoreVenue(ctx, input) {
    const actor = personActing(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    if (!ctx.db.deletion('venue', venue.id)) return
    if (!mayDeleteVenue(ctx, venue, actor)) refuse('forbidden', 'Not allowed to restore this venue')
    ctx.db.unmarkDeleted('venue', venue.id)
  },
} satisfies Handlers
