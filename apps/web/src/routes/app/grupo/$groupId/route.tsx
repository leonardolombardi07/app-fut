import { GroupId } from '@repo/domain'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { useGroup } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'

/* Everything under one group. Parses the id once and guards against unknown groups. */
export const Route = createFileRoute('/app/grupo/$groupId')({
  params: { parse: (raw) => ({ groupId: GroupId.parse(raw.groupId) }) },
  component: GroupLayout,
})

function GroupLayout() {
  const { groupId } = Route.useParams()
  const group = useGroup(groupId)
  return group ? <Outlet /> : <NotFound />
}
