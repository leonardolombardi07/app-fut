import { createFileRoute, redirect } from '@tanstack/react-router'
import { StatsSearch, StatsTab } from '../../../-shared/players/search'

const Search = StatsSearch.extend({ aba: StatsTab.optional().catch(undefined) })

/*
 * A redirect into Jogadores, for links shared before: the view they named with
 * all its filters, else the overview, never the attribute table.
 */
export const Route = createFileRoute('/app/grupo/$groupId/estatisticas/')({
  validateSearch: Search,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/app/grupo/$groupId/jogadores',
      params,
      search: { ...search, aba: search.aba ?? 'geral' },
      replace: true,
    })
  },
})
