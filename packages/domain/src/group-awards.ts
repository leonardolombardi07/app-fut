import {
  leaders,
  recordRate,
  resultPoints,
  type AssistLink,
  type GroupStats,
  type PlayerStats,
} from './group-stats'
import { regular } from './games-range'
import { type PlayerId } from './ids'
import { defaultFormation, type Lineup, type TeamSize } from './lineup'
import { Position } from './player'

/*
 * What the statistics say beyond the tables: who lifts a team, the best team
 * of the period, and one player's own story. All read from `groupStats`, so
 * they follow the same period and never disagree with the rankings.
 */

/** How a player's teammates do with them, against how the same teammates do apart. */
export type LiftStats = {
  playerId: PlayerId
  /** Aproveitamento of the teammates in games with the player, as a percentage. */
  withRate: number
  /** The same teammates in their games without the player. */
  withoutRate: number
  /** `withRate - withoutRate`, in percentage points. */
  lift: number
  /**
   * How much there is to compare: per teammate the smaller of games together
   * and games apart, added up. A minimum of games is asked of this.
   */
  sample: number
}

/**
 * The lift of everyone with something to compare. A teammate counts by the
 * games played together, and only when they also played apart: with fixed
 * teams nobody did, and nobody is listed.
 */
export function lifts(stats: GroupStats): LiftStats[] {
  type Sum = { weight: number; withSum: number; withoutSum: number; sample: number }
  const sums = new Map<PlayerId, Sum>()
  for (const pair of stats.combos[2]) {
    const [first, second] = pair.players
    if (first === undefined || second === undefined) continue
    for (const [playerId, mateId] of [
      [first, second],
      [second, first],
    ] as const) {
      const mate = stats.players.get(mateId)
      if (!mate) continue
      const apart = mate.games - pair.games
      if (apart <= 0) continue
      const sum = sums.get(playerId) ?? { weight: 0, withSum: 0, withoutSum: 0, sample: 0 }
      sum.weight += pair.games
      sum.withSum += pair.games * recordRate(pair)
      sum.withoutSum += pair.games * recordRate({ points: mate.points - pair.points, games: apart })
      sum.sample += Math.min(pair.games, apart)
      sums.set(playerId, sum)
    }
  }
  return [...sums].map(([playerId, sum]) => {
    const withRate = sum.withSum / sum.weight
    const withoutRate = sum.withoutSum / sum.weight
    return { playerId, withRate, withoutRate, lift: withRate - withoutRate, sample: sum.sample }
  })
}

/**
 * What picks the best team's outfield: points per game plus goals and assists
 * per game. `null` with no game.
 */
export function teamScore(
  row: Pick<PlayerStats, 'games' | 'points' | 'goalsInGames' | 'assists'>,
): number | null {
  return row.games === 0 ? null : (row.points + row.goalsInGames + row.assists) / row.games
}

export type BestTeam = {
  /** No bench; a goal nobody qualifies for is an empty place. */
  lineup: Lineup
  /** The outfield's `teamScore`. */
  scores: ReadonlyMap<PlayerId, number>
  /** Goals let in per game in goal, for the keeper picked. */
  keeperConceded: number | null
}

/**
 * The period's best team, in the group's usual formation. In goal, whoever let
 * in the fewest per game there; outfield, the best `teamScore` among those who
 * do not keep goal. Equal scores go to more games, then more goals, then the id,
 * so the same data always picks the same team. `undefined` when too few people
 * have the minimum of peladas to fill the outfield. A keeper needs as many
 * matches in goal: one pelada between the posts says little.
 */
export function bestTeam(
  stats: GroupStats,
  positions: ReadonlyMap<PlayerId, Position>,
  size: TeamSize,
  minDays: number,
): BestTeam | undefined {
  const rows = [...stats.players.values()]
  const keeper = rows
    .filter((row) => regular(row, minDays) && row.keeperGames >= minDays)
    .sort(
      (a, b) =>
        a.conceded / a.keeperGames - b.conceded / b.keeperGames ||
        b.keeperGames - a.keeperGames ||
        a.playerId.localeCompare(b.playerId),
    )[0]
  const formation = defaultFormation(size)
  const places = size - 1
  const outfield = rows
    .flatMap((row) => {
      const score = teamScore(row)
      if (score === null || !regular(row, minDays)) return []
      if (row.playerId === keeper?.playerId) return []
      if (positions.get(row.playerId) === 'goalkeeper') return []
      return [{ row, score }]
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.row.games - a.row.games ||
        b.row.goals - a.row.goals ||
        a.row.playerId.localeCompare(b.row.playerId),
    )
    .slice(0, places)
  if (outfield.length < places) return undefined
  /* From the back: by where each one usually plays. */
  const order = new Map(Position.options.map((position, index) => [position, index]))
  function depth(playerId: PlayerId): number {
    return order.get(positions.get(playerId) ?? 'centralMidfielder') ?? 0
  }
  const placed = [...outfield].sort(
    (a, b) => depth(a.row.playerId) - depth(b.row.playerId) || b.score - a.score,
  )
  return {
    lineup: {
      formation,
      slots: [keeper?.playerId ?? null, ...placed.map((pick) => pick.row.playerId)],
      bench: [],
    },
    scores: new Map(outfield.map((pick) => [pick.row.playerId, pick.score])),
    keeperConceded: keeper ? keeper.conceded / keeper.keeperGames : null,
  }
}

/** A record with someone, told from the story's player. */
export type StoryRecord = {
  playerId: PlayerId
  games: number
  won: number
  drawn: number
  lost: number
}

/**
 * One player's period among the others. Every list holds equals: nobody is
 * picked out of a tie. Empty where the data has nothing to say.
 */
export type PlayerStory = {
  /** Best aproveitamento on the same side, over the minimum of games, with a win. */
  bestPartners: readonly StoryRecord[]
  /** On the same side most often, at least twice. */
  closestPartners: readonly StoryRecord[]
  /** Opponents who beat them most, by wins minus losses, over the minimum of games. */
  nemeses: readonly StoryRecord[]
  /** Opponents they beat most. */
  victims: readonly StoryRecord[]
  /** Who set up most of their goals, and whose goals they set up most; twice at least. */
  feeders: readonly AssistLink[]
  targets: readonly AssistLink[]
}

function rateOf(row: StoryRecord): number {
  return recordRate({ games: row.games, points: row.won * resultPoints.won + row.drawn })
}

export function playerStory(stats: GroupStats, playerId: PlayerId, minGames: number): PlayerStory {
  const together: StoryRecord[] = stats.combos[2].flatMap((pair) => {
    const other = pair.players.find((id) => id !== playerId)
    if (other === undefined || !pair.players.includes(playerId)) return []
    return [
      { playerId: other, games: pair.games, won: pair.won, drawn: pair.drawn, lost: pair.lost },
    ]
  })
  /* A rivalry is told from its first id: turned around when the player is the second. */
  const against: StoryRecord[] = stats.rivalries.flatMap((rivalry) => {
    const [first, second] = rivalry.players
    if (first === playerId) {
      return [{ ...rivalry, playerId: second }]
    }
    if (second === playerId) {
      return [{ ...rivalry, playerId: first, won: rivalry.lost, lost: rivalry.won }]
    }
    return []
  })
  const duels = against.filter((row) => row.games >= minGames)
  return {
    bestPartners: leaders(
      together.filter((row) => row.games >= minGames && row.won > 0),
      (a, b) => rateOf(b) - rateOf(a) || b.games - a.games || b.won - a.won,
    ),
    closestPartners: leaders(
      together.filter((row) => row.games >= 2),
      (a, b) => b.games - a.games,
    ),
    nemeses: leaders(
      duels.filter((row) => row.lost > row.won),
      (a, b) => b.lost - b.won - (a.lost - a.won) || b.lost / b.games - a.lost / a.games,
    ),
    victims: leaders(
      duels.filter((row) => row.won > row.lost),
      (a, b) => b.won - b.lost - (a.won - a.lost) || b.won / b.games - a.won / a.games,
    ),
    feeders: leaders(
      stats.assistLinks.filter((link) => link.scorerId === playerId && link.goals >= 2),
      (a, b) => b.goals - a.goals,
    ),
    targets: leaders(
      stats.assistLinks.filter((link) => link.assistId === playerId && link.goals >= 2),
      (a, b) => b.goals - a.goals,
    ),
  }
}

/** Two players against and beside each other, told from the first. */
export type HeadToHead = {
  /** On opposite sides: `won` is the first one's wins. */
  against: StoryRecord | undefined
  /** On the same side. */
  together: StoryRecord | undefined
  /** Goals of the second set up by the first, and the other way. */
  served: number
  servedBack: number
}

export function headToHead(stats: GroupStats, first: PlayerId, second: PlayerId): HeadToHead {
  const rivalry = stats.rivalries.find(
    (row) => row.players.includes(first) && row.players.includes(second),
  )
  const pair = stats.combos[2].find(
    (row) => row.players.includes(first) && row.players.includes(second),
  )
  function goals(assistId: PlayerId, scorerId: PlayerId): number {
    return (
      stats.assistLinks.find((link) => link.assistId === assistId && link.scorerId === scorerId)
        ?.goals ?? 0
    )
  }
  return {
    against:
      rivalry === undefined
        ? undefined
        : rivalry.players[0] === first
          ? { ...rivalry, playerId: second }
          : { ...rivalry, playerId: second, won: rivalry.lost, lost: rivalry.won },
    together:
      pair === undefined
        ? undefined
        : {
            playerId: second,
            games: pair.games,
            won: pair.won,
            drawn: pair.drawn,
            lost: pair.lost,
          },
    served: goals(first, second),
    servedBack: goals(second, first),
  }
}

/** Round numbers worth a countdown: 10, 25, 50, then every 50, then every 100 past 300. */
export function nextMilestone(count: number): number {
  for (const mark of [10, 25, 50]) if (count < mark) return mark
  const step = count < 300 ? 50 : 100
  return (Math.floor(count / step) + 1) * step
}
