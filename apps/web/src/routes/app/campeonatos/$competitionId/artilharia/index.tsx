import { createFileRoute, redirect } from '@tanstack/react-router'

/** An old address: the scorers live in Jogadores, over its Rankings (architecture.md 11). */
export const Route = createFileRoute('/app/campeonatos/$competitionId/artilharia/')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/app/campeonatos/$competitionId/jogadores',
      params,
      search: { aba: 'rankings' },
      hash: 'artilharia',
      replace: true,
    })
  },
})
