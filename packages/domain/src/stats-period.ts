import { z } from 'zod'
import { CompetitionId, LocalDate, SessionId } from './ids'
import { QueryZone } from './ledger-view'

/*
 * What part of a group's history its statistics count, as the device asks for
 * it: the days are the device's own (a year or "the last twelve months"
 * resolved to its first and last day), read in `zone` (else the group's), so the answer never
 * depends on the server's clock. Shared by the queries that count the history
 * by period (`groupStats`, `groupFacts`).
 */
export const StatsPeriod = z.object({
  /** The first day counted, in `zone`. Absent: from the first game. */
  from: LocalDate.optional(),
  /** The last day counted, in `zone`. Absent: up to today. */
  to: LocalDate.optional(),
  /** The time zone the days are read in. Absent: the group's own (`groupTimeZone`). */
  zone: QueryZone.optional(),
  /** Only games on these days of the week (0 Sunday). Absent: every day. */
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  /** Only these peladas. Absent: every one. */
  sessionIds: z.array(SessionId).max(2000).optional(),
  /** Only these championships. Absent: every one. */
  competitionIds: z.array(CompetitionId).max(500).optional(),
})
export type StatsPeriod = z.infer<typeof StatsPeriod>

/** A period whose zone is settled: the asker's, else the group's. */
export type ZonedStatsPeriod = StatsPeriod & { zone: string }
