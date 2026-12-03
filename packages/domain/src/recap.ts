import { type MatchId, type PlayerId } from './ids'
import { sideStart, type Match, type MatchEvent } from './match'
import { type Position } from './player'
import { type PlayerRecord } from './stats'

/** Who leads a day by one number, every one of them when tied. */
export type DayLeader = {
  /** In a stable order, so a tie reads the same on every screen. */
  playerIds: readonly PlayerId[]
  value: number
}

/** The leaders of `rows` by `value`; absent when nobody has more than zero. */
export function leadersBy<Row extends { playerId: PlayerId }>(
  rows: Iterable<Row>,
  value: (row: Row) => number,
): DayLeader | undefined {
  const all = [...rows]
  const best = Math.max(0, ...all.map(value))
  if (best === 0) return undefined
  const playerIds = all
    .filter((row) => value(row) === best)
    .map((row) => row.playerId)
    .sort((a, b) => a.localeCompare(b))
  return { playerIds, value: best }
}

/**
 * The resenha's "Fominha da noite", in two: counting everyone, and leaving
 * the goalkeepers out. A floating goalkeeper plays every match of the night
 * for both sides, so the first is often theirs; the second is the outfield
 * player who never wanted to leave. Absent where nobody played a game.
 */
export type Fominhas = {
  all: DayLeader | undefined
  outfield: DayLeader | undefined
}

/**
 * Who kept goal on the day: whoever started in goal in more than half of the
 * games they played. Only lineups say who was in goal; a day whose lineups
 * name nobody in goal falls back to the players' own position.
 */
export function dayKeepers(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  records: ReadonlyMap<PlayerId, PlayerRecord>,
  positionOf: (playerId: PlayerId) => Position | undefined,
): Set<PlayerId> {
  const inGoal = new Map<PlayerId, number>()
  for (const match of matches) {
    const events = eventsByMatch.get(match.id) ?? []
    for (const side of ['home', 'away'] as const) {
      const keeper = sideStart(match, events, side)?.lineup.slots[0]
      if (keeper !== null && keeper !== undefined) inGoal.set(keeper, (inGoal.get(keeper) ?? 0) + 1)
    }
  }
  const keepers = new Set<PlayerId>()
  for (const record of records.values()) {
    const starts = inGoal.get(record.playerId) ?? 0
    const keeps =
      inGoal.size === 0 ? positionOf(record.playerId) === 'goalkeeper' : starts * 2 > record.games
    if (keeps) keepers.add(record.playerId)
  }
  return keepers
}

/** The day's most games, with the goalkeepers and without them. */
export function fominhas(
  records: ReadonlyMap<PlayerId, PlayerRecord>,
  keepers: ReadonlySet<PlayerId>,
): Fominhas {
  const everyone = [...records.values()]
  function games(record: PlayerRecord): number {
    return record.games
  }
  return {
    all: leadersBy(everyone, games),
    outfield: leadersBy(
      everyone.filter((record) => !keepers.has(record.playerId)),
      games,
    ),
  }
}

/** Whether both categories name the same people for the same count: one line is enough. */
export function sameLeaders(a: DayLeader | undefined, b: DayLeader | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return (
    a.value === b.value &&
    a.playerIds.length === b.playerIds.length &&
    a.playerIds.every((id, index) => b.playerIds[index] === id)
  )
}
