import { z } from 'zod'
import { type GroupStats, type PlayerStats } from './group-stats'
import { type PlayerId } from './ids'

/*
 * How many peladas a player needs for the statistics, as a range. Peladas, not
 * matches: how many matches fit in a day depends on the day, while turning up
 * is what makes someone a regular. Left alone, it is only a sample size: below
 * the minimum a player's rate does not count yet, and everyone is still
 * listed. Once someone chooses a range, the lists hold only the players inside
 * it: the regulars, or the occasional players among themselves.
 *
 * Pairs, groups, rivalries and keepers have no peladas of their own, so the
 * same number is their sample in matches.
 */

/** One end of the range: a number of peladas, or a share of the period's. */
export const GamesBound = z.discriminatedUnion('unit', [
  z.object({ unit: z.literal('count'), count: z.number().int().positive() }),
  z.object({ unit: z.literal('share'), percent: z.number().int().min(1).max(100) }),
])
export type GamesBound = z.infer<typeof GamesBound>

/**
 * Without a minimum it is the default one; without a maximum nobody is left
 * out.
 */
export const GamesFilter = z.object({
  min: GamesBound.optional(),
  max: GamesBound.optional(),
})
export type GamesFilter = z.infer<typeof GamesFilter>

/** The filter worked out for one period, in peladas. */
export type GamesRange = {
  min: number
  /** `undefined`: no cap. */
  max: number | undefined
  /**
   * The period's days, which a share is of: its peladas and, where a
   * championship counts, its match days. A day logged with only a tally
   * counts too: whoever is on it turned up.
   */
  days: number
  /** Whether the minimum is the default one. */
  automatic: boolean
}

/**
 * The default minimum: more than one pelada. One good day is luck; from the
 * second on, it starts to say something.
 */
export const defaultMinDays = 2

export function mostDays(stats: GroupStats): number {
  let most = 0
  for (const row of stats.players.values()) most = Math.max(most, row.days)
  return most
}

/**
 * The range in peladas. A share's minimum rounds up and its maximum down, so
 * "half of 21" is 11 or more, and 10 or fewer: each end keeps its promise. A
 * count above what anyone played comes down to it, so one pelada, or a period
 * nobody played twice in, never leaves the lists empty; a share does not, so
 * it means the same over any period.
 */
export function gamesRange(filter: GamesFilter, stats: GroupStats): GamesRange {
  const days = stats.totals.days
  const most = Math.max(1, mostDays(stats))
  const min = filter.min
  const max = filter.max
  return {
    min:
      min === undefined
        ? Math.min(defaultMinDays, most)
        : min.unit === 'count'
          ? Math.min(min.count, most)
          : Math.max(1, Math.ceil((min.percent * days) / 100)),
    max:
      max === undefined
        ? undefined
        : max.unit === 'count'
          ? max.count
          : Math.floor((max.percent * days) / 100),
    days,
    automatic: min === undefined,
  }
}

/** Whether a number of peladas falls in the range. */
export function inGamesRange(days: number, range: GamesRange): boolean {
  return days >= range.min && (range.max === undefined || days <= range.max)
}

/** Whether a player turned up often enough for their rates to count. */
export function regular(row: Pick<PlayerStats, 'days'>, min: number): boolean {
  return row.days >= min
}

/** Whether someone chose the range, rather than leaving the default minimum. */
export function chosenGames(filter: GamesFilter): boolean {
  return filter.min !== undefined || filter.max !== undefined
}

/**
 * The statistics of the players in the range only, without any pair, group,
 * rivalry or assist with someone outside it. The group's totals, days and
 * records stay: they are the period's, not the players'.
 */
export function playersInRange(stats: GroupStats, range: GamesRange): GroupStats {
  return keepPlayers(stats, (days) => inGamesRange(days, range))
}

/** The statistics without the players above the cap. */
export function capPlayers(stats: GroupStats, max: number | undefined): GroupStats {
  if (max === undefined) return stats
  return keepPlayers(stats, (days) => days <= max)
}

function keepPlayers(stats: GroupStats, keep: (days: number) => boolean): GroupStats {
  const players = new Map([...stats.players].filter(([, row]) => keep(row.days)))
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
