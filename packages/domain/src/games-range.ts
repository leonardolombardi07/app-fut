import { z } from 'zod'
import { suggestedMinGames, type GroupStats } from './group-stats'
import { type PlayerId } from './ids'

/*
 * How many games a player needs for the statistics, as a range. Left alone,
 * it is only a sample size: below the suggested minimum a rate, a pair or a
 * rivalry does not count yet, and everyone is still listed. Once someone
 * chooses a range, the lists hold only the players inside it: the regulars,
 * or the occasional players among themselves.
 */

/** One end of the range: a number of games, or a share of the period's matches. */
export const GamesBound = z.discriminatedUnion('unit', [
  z.object({ unit: z.literal('games'), games: z.number().int().positive() }),
  z.object({ unit: z.literal('share'), percent: z.number().int().min(1).max(100) }),
])
export type GamesBound = z.infer<typeof GamesBound>

/**
 * Without a minimum it is the suggested one, which follows the period; without
 * a maximum nobody is left out.
 */
export const GamesFilter = z.object({
  min: GamesBound.optional(),
  max: GamesBound.optional(),
})
export type GamesFilter = z.infer<typeof GamesFilter>

/** The filter worked out for one period, in games. */
export type GamesRange = {
  min: number
  /** `undefined`: no cap. */
  max: number | undefined
  /**
   * The period's matches with a lineup, which a share is of: a match logged
   * without one counts nobody's games, so it cannot count against them.
   */
  matches: number
  /** Whether the minimum is the suggested one. */
  automatic: boolean
}

export function mostGames(stats: GroupStats): number {
  let most = 0
  for (const row of stats.players.values()) most = Math.max(most, row.games)
  return most
}

/**
 * The range in games. A share's minimum rounds up and its maximum down, so
 * "half of 21" is 11 or more, and 10 or fewer: each end keeps its promise. A
 * count above what anyone played comes down to it, as the old stepper did; a
 * share does not, so it means the same over any period.
 */
export function gamesRange(filter: GamesFilter, stats: GroupStats): GamesRange {
  const matches = stats.totals.lineupMatches
  const most = mostGames(stats)
  const min = filter.min
  const max = filter.max
  return {
    min:
      min === undefined
        ? Math.min(suggestedMinGames(most), Math.max(1, most))
        : min.unit === 'games'
          ? Math.min(min.games, Math.max(1, most))
          : Math.max(1, Math.ceil((min.percent * matches) / 100)),
    max:
      max === undefined
        ? undefined
        : max.unit === 'games'
          ? max.games
          : Math.floor((max.percent * matches) / 100),
    matches,
    automatic: min === undefined,
  }
}

/** Whether a player's games fall in the range. */
export function inGamesRange(games: number, range: GamesRange): boolean {
  return games >= range.min && (range.max === undefined || games <= range.max)
}

/** Whether someone chose the range, rather than leaving the suggested minimum. */
export function chosenGames(filter: GamesFilter): boolean {
  return filter.min !== undefined || filter.max !== undefined
}

/**
 * The statistics of the players in the range only, without any pair, group,
 * rivalry or assist with someone outside it. The group's totals, days and
 * records stay: they are the period's, not the players'.
 */
export function playersInRange(stats: GroupStats, range: GamesRange): GroupStats {
  return keepPlayers(stats, (games) => inGamesRange(games, range))
}

/** The statistics without the players above the cap. */
export function capPlayers(stats: GroupStats, max: number | undefined): GroupStats {
  if (max === undefined) return stats
  return keepPlayers(stats, (games) => games <= max)
}

function keepPlayers(stats: GroupStats, keep: (games: number) => boolean): GroupStats {
  const players = new Map([...stats.players].filter(([, row]) => keep(row.games)))
  if (players.size === stats.players.size) return stats
  function kept(ids: readonly PlayerId[]): boolean {
    return ids.every((id) => players.has(id))
  }
  return {
    ...stats,
    players,
    combos: {
      2: stats.combos[2].filter((combo) => kept(combo.players)),
      3: stats.combos[3].filter((combo) => kept(combo.players)),
      4: stats.combos[4].filter((combo) => kept(combo.players)),
    },
    rivalries: stats.rivalries.filter((rivalry) => kept(rivalry.players)),
    assistLinks: stats.assistLinks.filter((link) => kept([link.assistId, link.scorerId])),
  }
}
