import { createFileRoute, redirect } from '@tanstack/react-router'
import { PlayersTab } from '../../../-shared/players/search'
import { YouSearch } from '../../../-shared/stats/you-search'

const Search = YouSearch.extend({ aba: PlayersTab.optional().catch(undefined) })

/**
 * A pelada's numbers are a view of its Jogadores. Shared links to this address
 * land there: on the view they named, else the numbers, never the people.
 */
export const Route = createFileRoute('/app/pelada/$sessionId/estatisticas/')({
  validateSearch: Search,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/app/pelada/$sessionId/jogadores',
      params,
      search: { ...search, aba: search.aba ?? 'geral' },
      replace: true,
    })
  },
})
