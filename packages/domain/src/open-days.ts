import { type AttributeDiff, type AttributeKey, type ScoreDiff } from './attribute-history'
import { AttributeGroup, attributesIn } from './attributes'
import { type MatchId, type PlayerId, type SessionId } from './ids'
import { type Match, type MatchEvent } from './match'
import { currentTallies, type SessionTally } from './session'
import { computeRecords, type PlayerRecord } from './stats'

/**
 * The days a served form has not counted yet, counted on the device and
 * added to it: the served history holds finished days only, while a screen
 * shows tonight's games as they end (docs/design/data-loading.md, section 5).
 *
 * Which days are counted is read from the answer itself, never from a
 * session's status: when a day is finished here, its status changes before
 * the answer that counts it arrives, and a rule on status would drop the
 * night's games in between, or count them twice after. A day that counts for
 * anyone is in that player's `sessionIds`; a day in nobody's counts for
 * nobody, so counting it here adds nothing it should not.
 */
export function withOpenDays(
  served: ReadonlyMap<PlayerId, PlayerRecord>,
  local: {
    /** The group's sessions, any status. */
    sessionIds: ReadonlySet<SessionId>
    matches: readonly Match[]
    matchEvents: readonly MatchEvent[]
    tallies: readonly SessionTally[]
  },
): Map<PlayerId, PlayerRecord> {
  const counted = new Set<SessionId>()
  for (const record of served.values()) for (const id of record.sessionIds) counted.add(id)
  function open(sessionId: SessionId): boolean {
    return local.sessionIds.has(sessionId) && !counted.has(sessionId)
  }
  /* Finished games only, as the served form: a game being played changes on every tap. */
  const matches = local.matches.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'session' &&
      open(match.context.sessionId),
  )
  const tallies = currentTallies(local.tallies.filter((tally) => open(tally.sessionId)))
  const merged = new Map(served)
  if (matches.length === 0 && tallies.size === 0) return merged
  const matchIds = new Set<MatchId>(matches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of local.matchEvents) {
    if (!matchIds.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId)
    if (list) list.push(event)
    else eventsByMatch.set(event.matchId, [event])
  }
  for (const [playerId, extra] of computeRecords(matches, eventsByMatch, { tallies })) {
    const before = merged.get(playerId)
    if (before === undefined) {
      merged.set(playerId, extra)
      continue
    }
    const sessionIds = new Set([...before.sessionIds, ...extra.sessionIds])
    merged.set(playerId, {
      playerId,
      games: before.games + extra.games,
      won: before.won + extra.won,
      drawn: before.drawn + extra.drawn,
      lost: before.lost + extra.lost,
      goals: before.goals + extra.goals,
      assists: before.assists + extra.assists,
      sessions: sessionIds.size,
      sessionIds,
    })
  }
  return merged
}

const attributeKeys = new Set<string>([
  'overall',
  ...AttributeGroup.options,
  ...AttributeGroup.options.flatMap((group) => attributesIn(group).map((detail) => detail.name)),
])

function isAttributeKey(key: string): key is AttributeKey {
  return attributeKeys.has(key)
}

/**
 * A served attribute diff (a list by key, as JSON carries it) as the map the
 * screens read. A key this build does not know is left out, as a number it
 * cannot show.
 */
export function attributeDiffFrom(
  entries: readonly ({ key: string } & ScoreDiff)[],
): AttributeDiff {
  const diff = new Map<AttributeKey, ScoreDiff>()
  for (const { key, from, to, delta } of entries) {
    if (isAttributeKey(key)) diff.set(key, { from, to, delta })
  }
  return diff
}
