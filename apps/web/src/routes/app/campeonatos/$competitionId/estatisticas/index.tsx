import { createFileRoute, redirect } from '@tanstack/react-router'
import { PlayersTab } from '../../../-shared/players/search'
import { YouSearch } from '../../../-shared/stats/you-search'

const Search = YouSearch.extend({ aba: PlayersTab.optional().catch(undefined) })

/*
 * A championship's numbers are views of its Jogadores now, the group's
 * screen scoped to it (C16.19). Links shared before keep working: the view
 * they named, else the numbers, never the people.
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
