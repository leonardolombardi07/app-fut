import { type GroupId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { useGroup, useStanding, useViewer } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { NotFound } from '../../../../-shared/not-found'
import { GroupMark } from '../../../../-shared/group-mark'
import { Bar, Block } from '@/components/ui/skeleton'
import { ScreenSkeleton } from '../../../../-shared/screen-skeleton'
import { Moves } from './-index/moves'
import { MovesSearch } from './-index/search'

/** "Quem subiu e quem caiu" in full: the group home's section opens it. */
export const Route = createFileRoute('/app/grupo/$groupId/jogadores/evolucao/')({
  validateSearch: MovesSearch,
  head: () => pageHead({ title: 'meta.group.moves.title' }),
  component: MovesScreen,
})

function MovesScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* Attributes are the group's. */
  return standing === 'outsider' ? <NotFound /> : <Guarded groupId={groupId} />
}

function Guarded({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const group = useGroup(groupId)
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  return (
    <Suspense
      fallback={
        <ScreenSkeleton
          mark={group && <GroupMark group={group} zoomable={false} />}
          groupName={group?.name}
          title={intl.formatMessage({ id: 'moves.title' })}
        >
          <div className="flex flex-col gap-4">
            <div className="flex gap-2 overflow-hidden">
              {Array.from({ length: 3 }, (_, index) => (
                <Bar key={index} className="h-11 w-32 shrink-0 rounded-full md:h-9" />
              ))}
            </div>
            <Block className="h-96" />
          </div>
        </ScreenSkeleton>
      }
    >
      <Moves
        groupId={groupId}
        group={group}
        search={search}
        onSearch={(next) => {
          void navigate({
            search: (previous) => ({ ...previous, ...next }),
            replace: true,
            resetScroll: false,
          })
        }}
      />
    </Suspense>
  )
}
