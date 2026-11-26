import { type GamesBound, type GamesFilter } from '@repo/domain'
import { z } from 'zod'

/*
 * The games filter in the address, so a shared card opens on the same
 * rankings: `min-max`, each end a number of games (`5`) or a share of the
 * period's matches (`50p`), either one left out. `50p` is half or more, `-10`
 * ten or fewer, `5-50p` both. Without it the minimum is the suggested one.
 */

const bound = '[0-9]{1,3}p?'
export const GamesParam = z
  .string()
  .regex(new RegExp(`^(${bound}|${bound}-|-${bound}|${bound}-${bound})$`))
export type GamesParam = z.infer<typeof GamesParam>

function boundOf(text: string | undefined): GamesBound | undefined {
  if (text === undefined || text === '') return undefined
  const share = text.endsWith('p')
  const value = Number(share ? text.slice(0, -1) : text)
  if (!Number.isInteger(value) || value < 1) return undefined
  return share ? { unit: 'share', percent: Math.min(100, value) } : { unit: 'games', games: value }
}

function textOf(bound: GamesBound | undefined): string {
  if (bound === undefined) return ''
  return bound.unit === 'share' ? `${String(bound.percent)}p` : String(bound.games)
}

export const automaticGames: GamesFilter = {}

export function gamesOf(param: GamesParam | undefined): GamesFilter {
  if (param === undefined) return automaticGames
  const [min, max] = param.split('-')
  const filter: GamesFilter = {}
  const low = boundOf(min)
  const high = boundOf(max)
  if (low !== undefined) filter.min = low
  if (high !== undefined) filter.max = high
  return filter
}

/** The address form; the automatic filter is left out. */
export function gamesParamOf(filter: GamesFilter): GamesParam | undefined {
  if (filter.min === undefined && filter.max === undefined) return undefined
  return filter.max === undefined
    ? textOf(filter.min)
    : `${textOf(filter.min)}-${textOf(filter.max)}`
}

export function sameGames(a: GamesFilter, b: GamesFilter): boolean {
  return gamesParamOf(a) === gamesParamOf(b)
}
