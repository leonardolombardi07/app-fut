import { type Player, type PlayerId, type Rating } from '@repo/domain'

/** How many a home or a rail card names: the podium. */
export const podium = 3

/**
 * The group's best rated, best first: only ratings that are settled, as a
 * provisional one says too little to rank anyone. For the home's ranking and
 * the Jogadores card, which must agree.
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
