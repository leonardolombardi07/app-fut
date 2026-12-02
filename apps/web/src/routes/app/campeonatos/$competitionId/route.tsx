import { CompetitionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'

/* Everything under one championship. Parses the id once for all its areas. */
export const Route = createFileRoute('/app/campeonatos/$competitionId')({
  head: () => pageHead({ description: 'meta.competition.description' }),
  params: { parse: (raw) => ({ competitionId: CompetitionId.parse(raw.competitionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  component: Outlet,
})
