import { PlayerId, TeamSize } from '@repo/domain'
import { z } from 'zod'
import { CompareFocus } from '../compare/focus'
import { metricIds } from '../stats/metric-ids'
import { ScopeSearch } from '../stats/scope-search'
import { YouSearch } from '../stats/you-search'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script; the old Elenco and Estatisticas addresses read it too, to
 * redirect here.
 */

/** The group's statistics' own views, as the old Estatisticas address named them. */
export const StatsTab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
export type StatsTab = z.infer<typeof StatsTab>

/**
 * The views of the group's Jogadores: its people (`elenco`, the first, left
 * out of the address), then their numbers, then the whole group's affinity
 * (`afinidade`, organizers only: `ties.view`; anyone else lands on the
 * people). `tabela` is no tab of its own any more: the numbers' overview and
 * table are one tab (`geral`) with two views, and an old link to it opens
 * that tab on its table.
 */
export const PlayersTab = z.enum(['elenco', ...StatsTab.options, 'afinidade'])
export type PlayersTab = z.infer<typeof PlayersTab>

/** Everything but the view: what the statistics read from the address. Who counts is shared with the Ranking geral. */
export const StatsSearch = ScopeSearch.extend({
  ...YouSearch.shape,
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

/**
 * Which ties the affinity tab shows: the declared ones of a level, or the
 * people nothing has been said about yet. Left out, every declared tie.
 */
export const Level = z.enum(['juntos', 'separados', 'sem'])
export type Level = z.infer<typeof Level>

/** List or matrix. Left out, the matrix where it fits and the list elsewhere. */
export const AffinityView = z.enum(['lista', 'matriz'])
export type AffinityView = z.infer<typeof AffinityView>

/**
 * What the affinity tab reads from the address. Its view is `modo`, as `ver`
 * is already Você's; the old Afinidade address named it `ver` and redirects.
 */
export const AffinitySearch = z.object({
  nivel: Level.optional().catch(undefined),
  modo: AffinityView.optional().catch(undefined),
})

/**
 * How the people, or the numbers, are shown: as a list (for the numbers, the
 * overview) or as the table. Left out, it is the screen's width that picks:
 * the list on a phone, the table on a wide window. Given, it is the person's
 * choice and wins.
 */
export const View = z.enum(['lista', 'tabela'])
export type View = z.infer<typeof View>

export const PlayersSearch = StatsSearch.extend({
  ...AffinitySearch.shape,
  aba: PlayersTab.optional().catch(undefined),
  vista: View.optional().catch(undefined),
})
export type PlayersSearch = z.infer<typeof PlayersSearch>

/**
 * The address of a pelada's or a championship's Jogadores: the group's, but
 * with no period and no sources, as one pelada or one championship is the
 * whole of what it counts. Who has played enough (`jogos`) stays.
 */
export const ScopedPlayersSearch = PlayersSearch.omit({
  periodo: true,
  peladas: true,
  campeonatos: true,
  dias: true,
})
export type ScopedPlayersSearch = z.infer<typeof ScopedPlayersSearch>

/** What the shared screen reads and writes in the address, in every scope. */
export type PlayersAddress = ScopedPlayersSearch
