import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useHomeGroupId, useViewer } from '@/lib/data'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/')({
  head: () => pageHead({ title: 'meta.app.title' }),
  component: Entry,
})

/*
 * `/app` is not a screen: it opens the group the person was last in, or their
 * own corner when they have no group. Decided here and not in `beforeLoad`,
 * because the groups come from live queries.
 */
function Entry() {
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  return groupId === undefined ? (
    <Navigate to="/app/voce" replace />
  ) : (
    <Navigate to="/app/grupo/$groupId" params={{ groupId }} replace />
  )
}
