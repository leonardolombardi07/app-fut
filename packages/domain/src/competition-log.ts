import { z } from 'zod'
import { RulingBody } from './competition'
import {
  CompetitionId,
  Instant,
  LogEntryId,
  MatchId,
  PlayerId,
  RulingId,
  SeriesId,
  StageId,
  TeamId,
} from './ids'
import { AbandonDecision } from './match'
import { squadOf } from './lineup'
import { type BoardTeam } from './session'

/*
 * The history of a championship: entries the server appends for its commands,
 * with who did it and when. Entries carry data, never text: the screens word
 * them. Append-only. Notices are derived from it.
 */

/** What a plan change touched. */
export const PlanPart = z.enum([
  'time',
  'court',
  'pairing',
  'round',
  'postponed',
  'referee',
  'reinforcements',
])
export type PlanPart = z.infer<typeof PlanPart>

export const SettingsPart = z.enum([
  'timing',
  'timeZone',
  'discipline',
  'registration',
  'availability',
  'referees',
])
export type SettingsPart = z.infer<typeof SettingsPart>

const teamIds = z.array(TeamId).max(64)

export const LogBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('created') }),
  z.object({
    kind: z.literal('teams'),
    added: teamIds,
    removed: teamIds,
    /** Teams whose name, colours or roster changed. */
    edited: teamIds,
  }),
  z.object({ kind: z.literal('gameAdded'), matchId: MatchId }),
  /** Players signed up or taken off, not on any team: rosters are `teams`. */
  z.object({
    kind: z.literal('players'),
    added: z.array(PlayerId).max(800),
    removed: z.array(PlayerId).max(800),
  }),
  z.object({
    kind: z.literal('planned'),
    changes: z
      .array(z.object({ matchId: MatchId, parts: z.array(PlanPart).min(1) }))
      .min(1)
      .max(200),
  }),
  z.object({ kind: z.literal('result'), matchId: MatchId }),
  z.object({
    kind: z.literal('walkover'),
    matchId: MatchId,
    absent: z.enum(['home', 'away', 'both']),
  }),
  z.object({ kind: z.literal('abandoned'), matchId: MatchId, decision: AbandonDecision }),
  /** An event taken back: a W.O., a goal, a decider. */
  z.object({ kind: z.literal('voided'), matchId: MatchId }),
  z.object({ kind: z.literal('discarded'), matchId: MatchId }),
  z.object({ kind: z.literal('restored'), matchId: MatchId }),
  z.object({ kind: z.literal('ruling'), rulingId: RulingId, body: RulingBody }),
  z.object({
    kind: z.literal('stages'),
    added: z.array(StageId).max(6),
    removed: z.array(StageId).max(6),
    edited: z.array(StageId).max(6),
  }),
  z.object({ kind: z.literal('settings'), parts: z.array(SettingsPart).min(1) }),
  z.object({ kind: z.literal('season'), seriesId: SeriesId, season: z.number().int().min(1) }),
])
export type LogBody = z.infer<typeof LogBody>
export type LogKind = LogBody['kind']

export const LogEntry = z.object({
  id: LogEntryId,
  competitionId: CompetitionId,
  at: Instant,
  by: PlayerId,
  body: LogBody,
  /** The teams it touches. Empty: everyone in the competition. */
  teams: teamIds,
})
export type LogEntry = z.infer<typeof LogEntry>

/** When a player last read a competition's notices. One row per player and competition. */
export const NoticesSeen = z.object({
  id: z.string().min(1),
  competitionId: CompetitionId,
  playerId: PlayerId,
  seenAt: Instant,
})
export type NoticesSeen = z.infer<typeof NoticesSeen>

export function noticesSeenKey(competitionId: CompetitionId, playerId: PlayerId): string {
  return `${competitionId}:${playerId}`
}

/** Entries that change something for the teams: what notices are made of. */
export function isNotice(body: LogBody): boolean {
  switch (body.kind) {
    case 'planned':
    case 'walkover':
    case 'abandoned':
    case 'ruling':
    case 'stages':
    case 'gameAdded':
    case 'discarded':
    case 'restored':
    case 'season':
      return true
    case 'created':
    case 'teams':
    case 'players':
    case 'result':
    case 'voided':
    case 'settings':
      return false
  }
}

/**
 * A player's unread notices in a competition: entries that touch their team,
 * or everyone, by somebody else, after they last looked. Newest first.
 */
export function noticesFor(input: {
  playerId: PlayerId
  teams: readonly BoardTeam[]
  log: readonly LogEntry[]
  seenAt: Instant | undefined
}): LogEntry[] {
  const own = input.teams
    .filter((team) => squadOf(team.lineup).includes(input.playerId))
    .map((team) => team.id)
  if (own.length === 0) return []
  return input.log
    .filter(
      (entry) =>
        isNotice(entry.body) &&
        entry.by !== input.playerId &&
        (input.seenAt === undefined || entry.at > input.seenAt) &&
        (entry.teams.length === 0 || entry.teams.some((teamId) => own.includes(teamId))),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
}
