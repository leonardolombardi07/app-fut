import { createFileRoute, redirect } from '@tanstack/react-router'

/*
 * A championship's discipline is content of its Jogadores now, after its
 * Rankings (C16.19). Links shared before land there, on the discipline.
 */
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
