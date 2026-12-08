import { type Player, type PlayerId, type Rating } from '@repo/domain'

/** How many the group home names: the podium. */
export const podium = 3

/**
 * The group's best rated, best first: only settled ratings, as a provisional
 * one says too little to rank anyone.
 */
export function topRated(
  ratings: ReadonlyMap<PlayerId, Rating>,
  players: ReadonlyMap<PlayerId, Player>,
  count = podium,
): { player: Player; rating: Rating }[] {
  return [...ratings]
    .filter(([, rating]) => !rating.provisional)
    .sort(([, a], [, b]) => b.value - a.value)
    .slice(0, count)
    .flatMap(([playerId, rating]) => {
      const player = players.get(playerId)
      return player ? [{ player, rating }] : []
    })
}
