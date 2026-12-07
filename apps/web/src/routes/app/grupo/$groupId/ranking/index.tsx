import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { ScopeSearch } from '../../../-shared/stats/scope-search'

/** The rankings the old page had, one a tab: the scores', then the results'. */
const View = z.enum([
  'rating',
  'attributes',
  'position',
  'goals',
  'assists',
  'wins',
  'games',
  'presence',
])

/* Read as the old page read it, so every link shared before still parses. */
const Search = ScopeSearch.extend({
  aba: View.optional().catch(undefined),
  atributo: z.string().optional().catch(undefined),
  linha: z.string().optional().catch(undefined),
})

/*
 * A redirect into Jogadores. A ranking by a score opens Elenco's list (in
 * order of overall); a ranking by results (goals, wins...) opens the Rankings
 * tab with who counts carried over, of all time unless the link said otherwise.
 */
export const Route = createFileRoute('/app/grupo/$groupId/ranking/')({
  validateSearch: Search,
  beforeLoad: ({ params, search }) => {
    const { aba, periodo, peladas, campeonatos, dias, jogos } = search
    if (aba === undefined || aba === 'rating' || aba === 'attributes' || aba === 'position') {
      throw redirect({
        to: '/app/grupo/$groupId/jogadores',
        params,
        search: { vista: 'lista' },
        replace: true,
      })
    }
    throw redirect({
      to: '/app/grupo/$groupId/jogadores',
      params,
      search: { aba: 'rankings', periodo: periodo ?? 'tudo', peladas, campeonatos, dias, jogos },
      replace: true,
    })
  },
})
