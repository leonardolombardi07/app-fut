import { SessionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'

/** Parses the id once for all child screens. */
export const Route = createFileRoute('/app/pelada/$sessionId')({
  head: () => pageHead({ description: 'meta.session.description' }),
  params: { parse: (raw) => ({ sessionId: SessionId.parse(raw.sessionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  /*
   * Not awaited, and imported on demand, as the signed-in area's own loader:
   * the day travels in the account's first request instead of after it.
   */
  loader: ({ params }) => {
    void import('@/lib/data/warm').then((module) => {
      module.warmDay(params.sessionId)
    })
  },
  component: Outlet,
})
