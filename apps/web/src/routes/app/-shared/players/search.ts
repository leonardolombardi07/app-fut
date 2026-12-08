import { PlayerId, TeamSize } from '@repo/domain'
import { z } from 'zod'
import { CompareFocus } from '../compare/focus'
import { metricIds } from '../stats/metric-ids'
import { ScopeSearch } from '../stats/scope-search'
import { YouSearch } from '../stats/you-search'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script; the Estatisticas and Afinidade redirects parse it too.
 */

export const StatsTab = z.enum(['geral', 'voce', 'duelo', 'destaques', 'rankings', 'tabela'])
export type StatsTab = z.infer<typeof StatsTab>

/**
 * `elenco` is left out of the address; `afinidade` is `ties.view` only.
 * `tabela` only parses links that name it: it opens the rankings on their table.
 */
export const PlayersTab = z.enum(['elenco', ...StatsTab.options, 'afinidade'])
export type PlayersTab = z.infer<typeof PlayersTab>

export const StatsSearch = ScopeSearch.extend({
  ...YouSearch.shape,
  /** The column the table is sorted by, when a ranking opened it. */
  ordem: z.enum(metricIds).optional().catch(undefined),
  /** Without the first, it is the viewer. */
  a: PlayerId.optional().catch(undefined),
  b: PlayerId.optional().catch(undefined),
  foco: CompareFocus.optional().catch(undefined),
  /** The best team's size; without it, the scope's team size. */
  jogadores: TeamSize.optional().catch(undefined),
  /** As "3-2-1"; without it, the usual one for its size. */
  formacao: z.string().max(20).optional().catch(undefined),
})

/** `sem`: the people nothing has been said about. Left out, every declared tie. */
export const Level = z.enum(['juntos', 'separados', 'sem'])
export type Level = z.infer<typeof Level>

/** Left out, the matrix where it fits and the list elsewhere. */
export const AffinityView = z.enum(['lista', 'matriz'])
export type AffinityView = z.infer<typeof AffinityView>

/** Its view is `modo`, as `ver` is the Voce tab's. */
export const AffinitySearch = z.object({
  nivel: Level.optional().catch(undefined),
  modo: AffinityView.optional().catch(undefined),
})

/**
 * Atributos and Rankings are lists and tables of the same rows; Rankings also
 * has its leaders' boards (`lideres`). Left out, the view's width picks
 * between list and table (`useView`).
 */
export const View = z.enum(['lista', 'tabela', 'lideres'])
export type View = z.infer<typeof View>

/** What a list-or-table view reads of the address: the boards are only the rankings'. */
export type ListView = Exclude<View, 'lideres'>
export function listViewOf(view: View | undefined): ListView | undefined {
  return view === 'lideres' ? undefined : view
}

export const PlayersSearch = StatsSearch.extend({
  ...AffinitySearch.shape,
  aba: PlayersTab.optional().catch(undefined),
  vista: View.optional().catch(undefined),
})
export type PlayersSearch = z.infer<typeof PlayersSearch>

/** A pelada's or a championship's: no period and no sources, as it is the whole of what it counts. */
export const ScopedPlayersSearch = PlayersSearch.omit({
  periodo: true,
  peladas: true,
  campeonatos: true,
  dias: true,
})
export type ScopedPlayersSearch = z.infer<typeof ScopedPlayersSearch>

export type PlayersAddress = ScopedPlayersSearch
