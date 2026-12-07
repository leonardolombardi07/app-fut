import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { AffinityView, Level } from '../../../-shared/players/search'

/* The old address named the view `ver`; on Jogadores that is Você's, so the tab reads `modo`. */
const Search = z.object({
  nivel: Level.optional().catch(undefined),
  ver: AffinityView.optional().catch(undefined),
})

/*
 * The group's affinity is a tab of its Jogadores now. Links shared before
 * keep working: the tab, with the level and the view they named.
 */
export const Route = createFileRoute('/app/grupo/$groupId/afinidade/')({
  validateSearch: Search,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/app/grupo/$groupId/jogadores',
      params,
      search: { aba: 'afinidade', nivel: search.nivel, modo: search.ver },
      replace: true,
    })
  },
})
