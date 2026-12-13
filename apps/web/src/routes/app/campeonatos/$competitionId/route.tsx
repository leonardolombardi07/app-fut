import { CompetitionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'

/* Parses the id once for all its areas. */
export const Route = createFileRoute('/app/campeonatos/$competitionId')({
  head: () => pageHead({ description: 'meta.competition.description' }),
  params: { parse: (raw) => ({ competitionId: CompetitionId.parse(raw.competitionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  /*
   * Not awaited, and imported on demand, as the signed-in area's own loader:
   * the championship travels in the account's first request instead of after it.
   */
  loader: ({ params }) => {
    void import('@/lib/data/warm').then((module) => {
      module.warmChampionship(params.competitionId)
    })
  },
  component: Outlet,
})
