import { CompetitionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'

/* Everything under one championship. Parses the id once for all its areas. */
export const Route = createFileRoute('/app/campeonatos/$competitionId')({
  params: { parse: (raw) => ({ competitionId: CompetitionId.parse(raw.competitionId) }) },
  component: Outlet,
})
