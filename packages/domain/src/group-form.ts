import {
  lastDiffs,
  lastOverallChanges,
  type AttributeChange,
  type AttributeDiff,
  type OverallChange,
} from './attribute-history'
import { type MatchId, type PlayerId, type SessionId } from './ids'
import { type Match, type MatchEvent } from './match'
import { type Player, type Position } from './player'
import { peerOf, peerScoresOf, presentBySession, type Review } from './review'
import { currentTallies, type Attendance, type Session, type SessionTally } from './session'
import { computeRecords, showUpHistory, type PlayerRecord } from './stats'
import { reliabilityOf } from './trust'

/*
 * How each player of a group stands over its finished days (data-loading.md
 * section 15, `groupForm`): results, what reviewers say, how reliably they
 * come, and the organizers' last change to their numbers. One answer for
 * every member. A day being played counts once it is finished: until then
 * the screen that shows it computes it from the day's own rows.
 */

export type PlayerForm = {
  playerId: PlayerId
  /** Absent: no game or tally counts them yet. */
  record: PlayerRecord | undefined
  /** From `minReviewersShown` reviewers (`peerOf`), for everyone alike. */
  peer: { mean: number; count: number } | null
  /** Show-up rate in percent, members only; absent without history. */
  reliability: number | null
  overallChange: OverallChange | null
  attributeDiff: AttributeDiff | null
  /**
   * The finished days they were at, in id order: answered in and not marked
   * absent, or on the pitch in one of the day's finished games
   * (`presentBySession`, the reading reviews use to tell who played together).
   */
  present: SessionId[]
}

export type GroupFormInput = {
  sessions: readonly Session[]
  matches: readonly Match[]
  matchEvents: readonly MatchEvent[]
  tallies: readonly SessionTally[]
  attendances: readonly Attendance[]
  /** The group's members, by Player (both shapes: `visibleMembershipsOf`). */
  members: readonly { playerId: PlayerId }[]
  players: readonly Player[]
  reviews: readonly Review[]
  attributeChanges: readonly AttributeChange[]
}

/** Every member, and everyone a finished day counts (a game, a tally, being there), by player id. */
export function groupFormOf(groupId: string, input: GroupFormInput): PlayerForm[] {
  const sessions = input.sessions.filter((session) => session.groupId === groupId)
  const finished = new Set<SessionId>(
    sessions.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
  )
  const matches = input.matches.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'session' &&
      finished.has(match.context.sessionId),
  )
  const matchIds = new Set<MatchId>(matches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of input.matchEvents) {
    if (!matchIds.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId)
    if (list) list.push(event)
    else eventsByMatch.set(event.matchId, [event])
  }
  const tallies = currentTallies(input.tallies.filter((tally) => finished.has(tally.sessionId)))
  const records = computeRecords(matches, eventsByMatch, { tallies })
  const attendances = input.attendances.filter((row) => finished.has(row.sessionId))
  const members = new Set<PlayerId>(input.members.map((member) => member.playerId))
  const players = new Map(input.players.map((player) => [player.id, player]))
  /* Members only: the log outlives a membership, and a removed player is not news. */
  function positionOfMember(playerId: PlayerId): Position | undefined {
    return members.has(playerId) ? players.get(playerId)?.position : undefined
  }
  const changes = input.attributeChanges.filter((change) => change.groupId === groupId)
  const overallChanges = lastOverallChanges(changes, positionOfMember)
  const diffs = lastDiffs(changes, positionOfMember)
  const reviews = input.reviews.filter((review) => review.groupId === groupId)
  const presentByDay = presentBySession({ attendances, matches, eventsByMatch })
  const presentOf = new Map<PlayerId, SessionId[]>()
  for (const [sessionId, there] of presentByDay) {
    for (const playerId of there)
      presentOf.set(playerId, [...(presentOf.get(playerId) ?? []), sessionId])
  }
  const everyone = [
    ...new Set<PlayerId>([...members, ...records.keys(), ...presentOf.keys()]),
  ].sort()
  return everyone.map((playerId) => ({
    playerId,
    record: records.get(playerId),
    peer: members.has(playerId)
      ? peerOf(peerScoresOf(reviews.filter((review) => review.playerId === playerId)))
      : null,
    reliability: members.has(playerId)
      ? reliabilityOf(showUpHistory(playerId, attendances, finished))
      : null,
    overallChange: overallChanges.get(playerId) ?? null,
    attributeDiff: diffs.get(playerId) ?? null,
    present: [...(presentOf.get(playerId) ?? [])].sort(),
  }))
}
