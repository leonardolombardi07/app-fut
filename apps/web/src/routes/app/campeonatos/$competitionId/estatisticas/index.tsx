import { createFileRoute, redirect } from '@tanstack/react-router'
import { PlayersTab } from '../../../-shared/players/search'
import { YouSearch } from '../../../-shared/stats/you-search'

const Search = YouSearch.extend({ aba: PlayersTab.optional().catch(undefined) })

/**
 * An old address: the numbers are views of Jogadores (architecture.md 11). It
 * lands on the view the link named, else the numbers, never the people.
 */
export const Route = createFileRoute('/app/campeonatos/$competitionId/estatisticas/')({
  validateSearch: Search,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/app/campeonatos/$competitionId/jogadores',
      params,
      search: { ...search, aba: search.aba ?? 'geral' },
      replace: true,
    })
  },
})
