import { createFileRoute, redirect } from '@tanstack/react-router'

/*
 * A championship's scorers are content of its Jogadores now, over its
 * Rankings (C16.19). Links shared before land there, on the scorers.
 */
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
