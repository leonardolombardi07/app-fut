import { createFileRoute, redirect } from '@tanstack/react-router'
import { ScopedStatsTab } from '../../../-shared/stats/scoped-stats-tab'
import { YouSearch } from '../../../-shared/stats/you-search'

const Search = YouSearch.extend({ aba: ScopedStatsTab.optional().catch(undefined) })

/*
 * A pelada's numbers are a view of its Jogadores now (the people and their
 * numbers in one place). Links shared before keep working: the view they
 * named, else the overview, never the attribute table.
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
