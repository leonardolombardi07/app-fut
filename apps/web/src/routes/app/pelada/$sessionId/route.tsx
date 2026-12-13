import { SessionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'
import { KeepDay } from './-route/keep-day'

/** Parses the id once for all child screens. */
export const Route = createFileRoute('/app/pelada/$sessionId')({
  head: () => pageHead({ description: 'meta.session.description' }),
  params: { parse: (raw) => ({ sessionId: SessionId.parse(raw.sessionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  component: DayLayout,
})

function DayLayout() {
  const { sessionId } = Route.useParams()
  return (
    <>
      {/* Beside the screens, never in their way: it shows nothing and waits for its own reads. */}
      <Suspense fallback={null}>
        <KeepDay sessionId={sessionId} />
      </Suspense>
      <Outlet />
    </>
  )
}
