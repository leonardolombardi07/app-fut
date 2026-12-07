import { z } from 'zod'
import { GamesParam } from './games-filter'
import { PeriodParam } from './period'
import { CompetitionsParam, SessionsParam, WeekdaysParam } from './scope'

/*
 * The statistics and the group's `ranking` address (which redirects) parse
 * the same filters, so a link carries them over. Apart from any screen, so a
 * route's search schema stays small in the first script.
 */
export const ScopeSearch = z.object({
  periodo: PeriodParam.optional().catch(undefined),
  /** These three left out mean all. */
  peladas: SessionsParam.optional().catch(undefined),
  campeonatos: CompetitionsParam.optional().catch(undefined),
  dias: WeekdaysParam.optional().catch(undefined),
  /** Without it, the suggested minimum. */
  jogos: GamesParam.optional().catch(undefined),
})
export type ScopeSearch = z.infer<typeof ScopeSearch>
