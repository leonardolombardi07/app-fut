import { PlayerId, TeamSize } from '@repo/domain'
import { z } from 'zod'
import { CompareFocus } from '../../../../-shared/compare/focus'
import { GamesParam } from '../../../../-shared/stats/games-filter'
import { metricIds } from '../../../../-shared/stats/metric-ids'
import { PeriodParam } from '../../../../-shared/stats/period'
import { CompetitionsParam, SessionsParam, WeekdaysParam } from '../../../../-shared/stats/scope'
import { YouView } from './you-view'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script; the old Elenco and Estatisticas addresses read it too, to
 * redirect here.
 */

/** The group's statistics' own views, as the old Estatisticas address named them. */
export const StatsTab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
export type StatsTab = z.infer<typeof StatsTab>

/**
 * The views of the group's Jogadores: its people as the attribute table
 * (`elenco`, the first, left out of the address), then their numbers.
 */
export const PlayersTab = z.enum(['elenco', ...StatsTab.options])
export type PlayersTab = z.infer<typeof PlayersTab>

/** Everything but the view: what the statistics read from the address. */
export const StatsSearch = z.object({
  /** Você's own view: its summary or, with `jogos`, the viewer's games one by one. */
  ver: YouView.optional().catch(undefined),
  periodo: PeriodParam.optional().catch(undefined),
  /** Which peladas, championships and weekdays count; each left out means all. */
  peladas: SessionsParam.optional().catch(undefined),
  campeonatos: CompetitionsParam.optional().catch(undefined),
  dias: WeekdaysParam.optional().catch(undefined),
  /** How many games a player needs; without it, the suggested minimum. */
  jogos: GamesParam.optional().catch(undefined),
  /** The column the table is sorted by, when a ranking opened it. */
  ordem: z.enum(metricIds).optional().catch(undefined),
  /** The two sides of the mano a mano. Without the first, it is the viewer. */
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
  /** What the mano a mano compares; without it, both. */
  foco: CompareFocus.optional().catch(undefined),
  /** The best team's players on the pitch; without it, the group's usual team. */
  jogadores: TeamSize.optional().catch(undefined),
  /** The best team's formation, as "3-2-1"; without it, the usual one for its size. */
  formacao: z.string().max(20).optional().catch(undefined),
})

export const PlayersSearch = StatsSearch.extend({ aba: PlayersTab.optional().catch(undefined) })
export type PlayersSearch = z.infer<typeof PlayersSearch>
