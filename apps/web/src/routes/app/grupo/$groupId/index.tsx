import { Navigate, createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { useGroup, useStanding, useViewer } from '@/lib/data'
import { GroupHome } from './-index/group-home'
import { HomeSkeleton } from './-index/home-skeleton'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/grupo/$groupId/')({
  head: () => pageHead({ title: 'meta.group.overview.title' }),
  component: GroupHomeScreen,
})

/* A group's own address is its home, for the people in it. Anyone else gets what the group says about itself. */
function GroupHomeScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing, can } = useStanding(groupId, viewer.playerId)
  const group = useGroup(groupId)
  if (standing === 'outsider') {
    return <Navigate to="/app/grupo/$groupId/sobre" params={{ groupId }} replace />
  }
  /* The same rules as the home's own shortcuts, so the skeleton leaves them their row. */
  const shortcuts = [can('session.manage'), can('roster.edit'), can('competition.manage')].filter(
    Boolean,
  ).length
  return (
    <Suspense fallback={<HomeSkeleton group={group} shortcuts={shortcuts} />}>
      <GroupHome groupId={groupId} viewerId={viewer.playerId} />
    </Suspense>
  )
}
