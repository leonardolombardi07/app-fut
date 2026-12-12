import { CourtId, PlayerId, VenueId, type ResourceName, type Row } from '@repo/domain'
import { type Probes } from '@repo/rules'
import { type Db } from './db'
import { hiddenOf, isHidden } from './deletions'
import { membershipsOf, namedOutside, playersOf } from './standing'
import { venueUsed } from './venue-use'

/**
 * The probes of `@repo/rules` answered from memory: for each, the scan its
 * helper made before it moved behind the probe (C22.8 part 2, step 3), over
 * the store unwatched. The API answers the same until it loads per scope;
 * then each is a query on an index (docs/design/notes/w25-handlers-move.md).
 */
export function memoryProbes(db: Db): Probes {
  return {
    addressUsers(address) {
      function uses(row: {
        id: string
        slug?: string | undefined
        formerSlugs?: readonly string[] | undefined
      }): boolean {
        return (
          row.id.toLowerCase() === address ||
          row.slug?.toLowerCase() === address ||
          (row.formerSlugs ?? []).some((former) => former.toLowerCase() === address)
        )
      }
      return {
        sessions: db.rows('sessions').filter(uses),
        competitions: db.rows('competitions').filter(uses),
      }
    },
    codeHolders(code) {
      return {
        people: db.rows('people').filter((row) => row.code === code),
        players: db.rows('players').filter((row) => row.code === code),
      }
    },
    venueInUse(venueId) {
      const hidden = hiddenOf(db)
      return venueUsed(
        <Name extends ResourceName>(name: Name): Row<Name>[] =>
          db.rows(name).filter((row) => !isHidden(name, row, hidden)),
        VenueId.parse(venueId),
      )
    },
    courtInUse(given) {
      const courtId = CourtId.parse(given)
      return (
        db
          .rows('sessions')
          .some(
            (session) =>
              session.courtId === courtId ||
              session.places?.some((use) => use.courtIds.includes(courtId)),
          ) ||
        db
          .rows('competitions')
          .some((row) => row.places?.some((use) => use.courtIds.includes(courtId))) ||
        db
          .rows('matches')
          .some((match) =>
            match.context.kind === 'competition'
              ? match.context.courtId === courtId
              : match.context.place?.courtId === courtId,
          ) ||
        db
          .rows('groups')
          .some((group) => (group.slots ?? []).some((slot) => slot.courtId === courtId))
      )
    },
    bookingsFor(target) {
      const sessions = new Set(target.sessions)
      const competitions = new Set(target.competitions)
      return db
        .rows('bookings')
        .filter(
          (booking) =>
            (target.group !== undefined && booking.groupId === target.group) ||
            (booking.purpose.kind === 'session' && sessions.has(booking.purpose.sessionId)) ||
            (booking.purpose.kind === 'competition' &&
              competitions.has(booking.purpose.competitionId)),
        )
    },
    networkOf(given) {
      const ids = new Set<string>(given)
      const attendances = db.rows('attendances').filter((row) => ids.has(row.playerId))
      const days = new Set<string>(attendances.map((row) => row.sessionId))
      return {
        attendances,
        sessions: db.rows('sessions').filter((row) => days.has(row.id)),
        vouches: db.rows('vouches').filter((row) => ids.has(row.playerId)),
      }
    },
    seriesCups(seriesId) {
      return db.rows('competitions').filter((row) => row.series?.seriesId === seriesId)
    },
    venueReach(actorId) {
      const actor = PlayerId.parse(actorId)
      const mine = playersOf(db, actor)
      return {
        adminOf: membershipsOf(db)
          .filter((membership) => mine.has(membership.playerId) && membership.role === 'admin')
          .flatMap((membership) => db.get('groups', membership.groupId) ?? []),
        managerOf: db.rows('clubs').filter((club) => club.managers.includes(namedOutside(actor))),
      }
    },
  }
}
