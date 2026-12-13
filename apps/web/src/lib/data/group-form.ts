import {
  attributeDiffFrom,
  computeRating,
  overallOf,
  withOpenDays,
  type AttributeDiff,
  type GroupId,
  type MatchId,
  type OverallChange,
  type PlayerId,
  type PlayerRecord,
  type Rating,
  type SessionId,
} from '@repo/domain'
import { useMemo } from 'react'
import { useMatchEvents, useMatches } from './day-rows'
import { useInGroup } from './in-group'
import { useNamedQueries } from './named-queries'
import { useMemberships, usePlayers, useGroupOpenSessions } from './queries'
import { useTallies } from './day-rows'
import { coreSubject, daySubject } from './subjects/rows'

/**
 * How each player of a group stands: the served form of its finished days
 * (`groupForm`), with the days it has not counted yet counted here
 * (`withOpenDays`), so tonight's games show as they end. The same names and
 * shapes as `GroupInsights` had, for the screens that read only these.
 */
export type GroupForm = {
  records: Map<PlayerId, PlayerRecord>
  ratings: Map<PlayerId, Rating>
  /** How each player's overall moved the last time the organizers changed it. */
  overallChanges: Map<PlayerId, OverallChange>
  /** Each player's last snapshot against the one before: every number, zero moves included. */
  attributeDiffs: Map<PlayerId, AttributeDiff>
  /** Show-up rate in percent; absent when a player has no history. */
  reliability: Map<PlayerId, number>
}

const noIds: SessionId[] = []
const noInputs: { groupId: GroupId }[] = []

/**
 * Empty for a reader outside the group (`useInGroup`): its form is not asked,
 * and one day they were hired for is not counted either, which would read as
 * the group's form. The screen says it is not shown to them.
 */
export function useGroupForm(groupId: GroupId): GroupForm {
  const inGroup = useInGroup(groupId)
  const [served] = useNamedQueries('groupForm', inGroup ? [{ groupId }] : noInputs)
  const sessions = useGroupOpenSessions(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])

  const servedRecords = useMemo(() => {
    const records = new Map<PlayerId, PlayerRecord>()
    for (const entry of served?.players ?? []) {
      if (entry.record === undefined) continue
      records.set(entry.playerId, {
        playerId: entry.playerId,
        ...entry.record,
        sessionIds: new Set(entry.record.sessionIds),
      })
    }
    return records
  }, [served])

  /* Only the days the answer has not counted: their tallies and finished games. */
  const open = useMemo(() => {
    if (!inGroup) return noIds
    const counted = new Set<SessionId>()
    for (const record of servedRecords.values()) {
      for (const id of record.sessionIds) counted.add(id)
    }
    return sessions.flatMap((session) => (counted.has(session.id) ? [] : [session.id]))
  }, [inGroup, sessions, servedRecords])
  const openTallies = useTallies(open.length === 0 ? noIds : open)
  /* The days not counted, each from its own subject. */
  const openDays = useMemo(() => open.map(daySubject), [open])
  const dayMatches = useMatches(openDays)
  /* Finished only: a game being played changes on every tap of the board. */
  const openMatches = useMemo(() => {
    const ids = new Set(open)
    return dayMatches.filter(
      (match) =>
        match.status === 'finished' &&
        match.context.kind === 'session' &&
        ids.has(match.context.sessionId),
    )
  }, [dayMatches, open])
  const openMatchIds = useMemo<MatchId[]>(() => openMatches.map((match) => match.id), [openMatches])
  const openEvents = useMatchEvents(openDays, openMatchIds)

  return useMemo(() => {
    const records = withOpenDays(servedRecords, {
      sessionIds: new Set(open),
      matches: openMatches,
      matchEvents: openEvents,
      tallies: openTallies,
    })
    const byPlayer = new Map((served?.players ?? []).map((entry) => [entry.playerId, entry]))
    const ratings = new Map<PlayerId, Rating>()
    const reliability = new Map<PlayerId, number>()
    for (const membership of memberships) {
      const record = records.get(membership.playerId)
      const entry = byPlayer.get(membership.playerId)
      ratings.set(
        membership.playerId,
        computeRating({
          /* No position is read as an all-round outfield player, never as an assumed one. */
          overall: overallOf(membership.attributes, players.get(membership.playerId)?.position),
          peer: entry?.peer ?? null,
          results: {
            won: record?.won ?? 0,
            drawn: record?.drawn ?? 0,
            lost: record?.lost ?? 0,
          },
        }),
      )
      if (entry?.reliability !== undefined) reliability.set(membership.playerId, entry.reliability)
    }
    const overallChanges = new Map<PlayerId, OverallChange>()
    const attributeDiffs = new Map<PlayerId, AttributeDiff>()
    for (const entry of served?.players ?? []) {
      if (entry.overallChange !== undefined) overallChanges.set(entry.playerId, entry.overallChange)
      if (entry.attributeDiff !== undefined) {
        attributeDiffs.set(entry.playerId, attributeDiffFrom(entry.attributeDiff))
      }
    }
    return { records, ratings, overallChanges, attributeDiffs, reliability }
  }, [served, servedRecords, open, openMatches, openEvents, openTallies, memberships, players])
}
