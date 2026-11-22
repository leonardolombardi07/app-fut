import { z } from 'zod'
import { AttendanceId, GroupId, Instant, PlayerId, SessionId, TeamId, VenueId } from './ids'
import { Centavos } from './money'

/** One match day: a pool of players, many teams formed and re-formed, many matches. */
export const Session = z.object({
  id: SessionId,
  groupId: GroupId,
  venueId: VenueId,
  startsAt: Instant,
  /** Confirmed places. Answers beyond it wait in line. */
  capacity: z.number().int().positive(),
  courtCost: Centavos,
  status: z.enum(['scheduled', 'live', 'finished', 'cancelled']),
})
export type Session = z.infer<typeof Session>

/**
 * A player's answer for a session. Whether an "in" is confirmed or waitlisted is
 * NOT stored: it is derived from the order of answers and the capacity, so a
 * dropout promotes the next in line without any update to other rows.
 */
export const Attendance = z.object({
  id: AttendanceId,
  sessionId: SessionId,
  playerId: PlayerId,
  answer: z.enum(['in', 'out']),
  answeredAt: Instant,
  /** Marked by the admin on session day. `null` until the pass is done. */
  present: z.boolean().nullable(),
})
export type Attendance = z.infer<typeof Attendance>

export type Roster = {
  confirmed: Attendance[]
  waitlist: Attendance[]
  out: Attendance[]
}

/** Derive the roster of one session: first come, first confirmed. */
export function rosterOf(capacity: number, attendances: readonly Attendance[]): Roster {
  const queue = attendances
    .filter((attendance) => attendance.answer === 'in')
    .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
  return {
    confirmed: queue.slice(0, capacity),
    waitlist: queue.slice(capacity),
    out: attendances.filter((attendance) => attendance.answer === 'out'),
  }
}

export type RosterPlace =
  | { status: 'confirmed' }
  | { status: 'waitlisted'; position: number }
  | { status: 'out' }
  | { status: 'unanswered' }

export function placeOf(roster: Roster, playerId: PlayerId): RosterPlace {
  if (roster.confirmed.some((a) => a.playerId === playerId)) return { status: 'confirmed' }
  const position = roster.waitlist.findIndex((a) => a.playerId === playerId)
  if (position >= 0) return { status: 'waitlisted', position: position + 1 }
  if (roster.out.some((a) => a.playerId === playerId)) return { status: 'out' }
  return { status: 'unanswered' }
}

export const Kit = z.enum(['blue', 'orange', 'green', 'yellow', 'white', 'black'])
export type Kit = z.infer<typeof Kit>

/** A throwaway team within a session. */
export const SessionTeam = z.object({
  id: TeamId,
  sessionId: SessionId,
  name: z.string().min(1),
  kit: Kit,
  playerIds: z.array(PlayerId),
})
export type SessionTeam = z.infer<typeof SessionTeam>
