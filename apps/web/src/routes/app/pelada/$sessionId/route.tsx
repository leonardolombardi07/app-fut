import { SessionId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { MediaSearch } from '../../-shared/media/viewer-search'
import { pageHead } from '@/lib/head'
import { PageGroup, useSession } from '@/lib/data'

/** Parses the id once for all child screens. */
export const Route = createFileRoute('/app/pelada/$sessionId')({
  head: () => pageHead({ description: 'meta.session.description' }),
  params: { parse: (raw) => ({ sessionId: SessionId.parse(raw.sessionId) }) },
  /* A photo or video open over any of its areas. */
  validateSearch: MediaSearch,
  component: SessionLayout,
})

function SessionLayout() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  /* Who the viewer is on every area follows this pelada's group, not the one picked. */
  return (
    <PageGroup value={session?.groupId}>
      <Outlet />
    </PageGroup>
  )
}
