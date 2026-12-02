import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useStanding, useViewer } from '@/lib/data'
import { GroupHome } from './-index/group-home'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/grupo/$groupId/')({
  head: () => pageHead({ title: 'meta.group.overview.title' }),
  component: GroupHomeScreen,
})

/* A group's own address is its home, for the people in it. Anyone else gets what the group says about itself. */
function GroupHomeScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  if (standing === 'outsider') {
    return <Navigate to="/app/grupo/$groupId/sobre" params={{ groupId }} replace />
  }
  return <GroupHome groupId={groupId} viewerId={viewer.playerId} />
}
