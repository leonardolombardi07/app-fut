import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { AffinityView, Level } from '../../../-shared/players/search'

/* The old address named the view `ver`; on Jogadores that is Voce's, so the tab reads `modo`. */
const Search = z.object({
  nivel: Level.optional().catch(undefined),
  ver: AffinityView.optional().catch(undefined),
})

/* A redirect into Jogadores' affinity tab, with the level and the view the link named. */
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
