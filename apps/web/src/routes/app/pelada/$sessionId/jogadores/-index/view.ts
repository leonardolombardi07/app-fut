import { z } from 'zod'
import { ScopedStatsTab } from '../../../../-shared/stats/scoped-stats-tab'
import { YouSearch } from '../../../../-shared/stats/you-search'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script; the old Estatisticas address reads it too, to redirect here.
 */

/**
 * The views of a pelada's Jogadores: the group's attribute table of who
 * comes (`elenco`, for the group's people), then the day's numbers.
 */
export const PlayersView = z.enum(['elenco', ...ScopedStatsTab.options])
export type PlayersView = z.infer<typeof PlayersView>

export const PlayersSearch = YouSearch.extend({ aba: PlayersView.optional().catch(undefined) })
