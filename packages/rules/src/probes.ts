import { type Row } from '@repo/domain'

/*
 * The questions a command asks about the whole store (C22.8 part 2,
 * docs/design/notes/w25-handlers-move.md section 3, the hard cases): each is
 * answered by an index once the API loads per scope, never from a group's
 * rows. Today the mock and the API answer them from memory (`memoryProbes`
 * in `@repo/mocks`) with exactly the scan each helper did before, so moving a
 * helper behind its probe changes no answer.
 *
 * A row a probe returns is read by key: the scope guard lets the command
 * read and write it (a court given back in a venue's agenda), as the scoped
 * loader will after its resolve.
 */
export type Probes = {
  /**
   * [a] Peladas and championships whose id, address or former address is
   * `address`, case aside: `slugsInUseOf` of them says whether that one
   * address is free exactly as it would of every row.
   */
  addressUsers: (address: string) => {
    sessions: readonly Row<'sessions'>[]
    competitions: readonly Row<'competitions'>[]
  }
  /** [b] Who holds a code: people and Players. */
  codeHolders: (code: string) => {
    people: readonly Row<'people'>[]
    players: readonly Row<'players'>[]
  }
  /** [e] Whether anything still in sight points at the venue (`venue-use.ts`). */
  venueInUse: (venueId: string) => boolean
  /** [e] Whether any session, championship, game or usual slot points at the court. */
  courtInUse: (courtId: string) => boolean
  /** [g] The bookings asked for these sessions or championships, or by the group. */
  bookingsFor: (target: BookingTarget) => readonly Row<'bookings'>[]
  /**
   * [h] One person's network across groups: the attendances of their ids (a
   * Person and every Player linked to them), those days, the vouches for them.
   */
  networkOf: (ids: readonly string[]) => {
    attendances: readonly Row<'attendances'>[]
    sessions: readonly Row<'sessions'>[]
    vouches: readonly Row<'vouches'>[]
  }
  /** [n] The championships of a league, every season. */
  seriesCups: (seriesId: string) => readonly Row<'competitions'>[]
  /** [f] The groups the actor runs and the clubs they manage: who may edit a venue. */
  venueReach: (actor: string) => {
    adminOf: readonly Row<'groups'>[]
    managerOf: readonly Row<'clubs'>[]
  }
}

/** Whose bookings are given back: a session's, a championship's, or everything a group asked for. */
export type BookingTarget = {
  readonly sessions?: readonly string[]
  readonly competitions?: readonly string[]
  readonly group?: string
}

/** The resources a probe answers with, which the guard admits as read by key. */
export type ProbedResource =
  | 'sessions'
  | 'competitions'
  | 'people'
  | 'players'
  | 'bookings'
  | 'attendances'
  | 'vouches'
  | 'groups'
  | 'clubs'

/**
 * Tells the guard that rows were read by key, through a probe: only read,
 * except the bookings a group gives back, which the command then changes.
 */
export type Admit = (
  resource: ProbedResource,
  rows: readonly { id: string }[],
  use: 'read' | 'write',
) => void

/** The probes, every answer admitted to the guard as read by key. */
export function admittedProbes(probes: Probes, admit: Admit): Probes {
  return {
    addressUsers(address) {
      const found = probes.addressUsers(address)
      admit('sessions', found.sessions, 'read')
      admit('competitions', found.competitions, 'read')
      return found
    },
    codeHolders(code) {
      const found = probes.codeHolders(code)
      admit('people', found.people, 'read')
      admit('players', found.players, 'read')
      return found
    },
    venueInUse: (venueId) => probes.venueInUse(venueId),
    courtInUse: (courtId) => probes.courtInUse(courtId),
    bookingsFor(target) {
      const rows = probes.bookingsFor(target)
      admit('bookings', rows, 'write')
      return rows
    },
    networkOf(ids) {
      const found = probes.networkOf(ids)
      admit('attendances', found.attendances, 'read')
      admit('sessions', found.sessions, 'read')
      admit('vouches', found.vouches, 'read')
      return found
    },
    seriesCups(seriesId) {
      const rows = probes.seriesCups(seriesId)
      admit('competitions', rows, 'read')
      return rows
    },
    venueReach(actor) {
      const found = probes.venueReach(actor)
      admit('groups', found.adminOf, 'read')
      admit('clubs', found.managerOf, 'read')
      return found
    },
  }
}
