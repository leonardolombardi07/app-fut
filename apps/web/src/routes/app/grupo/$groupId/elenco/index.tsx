import { createFileRoute, redirect } from '@tanstack/react-router'

/* A redirect into Jogadores, whose first view is the roster, for links shared before. */
export const Route = createFileRoute('/app/grupo/$groupId/elenco/')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/app/grupo/$groupId/jogadores', params, replace: true })
  },
})
