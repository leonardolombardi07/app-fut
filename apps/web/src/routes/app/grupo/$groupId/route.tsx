import { GroupId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { setCurrentGroup, useGroup, useStanding, useViewer } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { pageHead } from '@/lib/head'

/* Everything under one group. Parses the id once and guards against unknown groups. */
export const Route = createFileRoute('/app/grupo/$groupId')({
  head: () => pageHead({ description: 'meta.group.description' }),
  params: { parse: (raw) => ({ groupId: GroupId.parse(raw.groupId) }) },
  component: GroupLayout,
})

function GroupLayout() {
  const { groupId } = Route.useParams()
  const group = useGroup(groupId)
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  const mine = Boolean(group) && standing !== 'outsider'
  /*
   * Opening one of your groups makes it the one the app comes back to. A
   * pelada or a championship opened by link does not: going back restores
   * the group you were in.
   */
  useEffect(() => {
    if (mine) setCurrentGroup(groupId)
  }, [mine, groupId])
  return group ? <Outlet /> : <NotFound />
}
