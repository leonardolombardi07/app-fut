import { createFileRoute, redirect } from '@tanstack/react-router'

/* The roster is the first view of the group's Jogadores now: links shared before keep working. */
export const Route = createFileRoute('/app/grupo/$groupId/elenco/')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/app/grupo/$groupId/jogadores', params, replace: true })
  },
})
