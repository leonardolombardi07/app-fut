import { type QueryResult } from '@repo/domain'
import { useNamedQueryKept } from './named-queries'

export type ComingGame = QueryResult<'comingGamesOnPage'>['games'][number]

/**
 * The viewer's championship games still on the schedule, in every group
 * they are in (`comingGames`), earliest first; which are still ahead is the
 * caller's clock to say. `undefined` while there is no answer (the first ask
 * failed, or an API that does not know it): the caller shows the rest.
 */
export function useComingGames(): readonly ComingGame[] | undefined {
  return useNamedQueryKept('comingGamesOnPage', {})?.games
}
