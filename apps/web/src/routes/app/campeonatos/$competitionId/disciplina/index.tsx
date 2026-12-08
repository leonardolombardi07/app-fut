import { createFileRoute, redirect } from '@tanstack/react-router'

/** An old address: the discipline lives in Jogadores, after its Rankings (architecture.md 11). */
export const Route = createFileRoute('/app/campeonatos/$competitionId/disciplina/')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/app/campeonatos/$competitionId/jogadores',
      params,
      search: { aba: 'rankings' },
      hash: 'disciplina',
      replace: true,
    })
  },
})
