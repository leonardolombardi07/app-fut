import { Outlet, createFileRoute, useLocation } from '@tanstack/react-router'
import { DataGate, useHomeGroupId, useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useAppTheme } from '@/lib/theme'
import { BottomNav } from './-route/bottom-nav'
import { HistoryNoticeBar } from './-route/history-notice'
import { useHistoryKeys } from './-route/use-history-keys'

/* Signed-in area. Client-rendered during the mock phase: data lives in the browser. */
export const Route = createFileRoute('/app')({
  ssr: false,
  component: AppLayout,
})

function AppLayout() {
  useAppTheme()
  return (
    <DataGate>
      <Shell />
    </DataGate>
  )
}

function Shell() {
  useHistoryKeys()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const { pathname } = useLocation()
  /* The session-day board and the scoreboard own the whole screen. */
  const immersive = pathname.endsWith('/campo') || pathname.endsWith('/placar')

  return (
    <>
      <div className={cn('min-h-dvh w-full bg-surface', !immersive && 'md:flex')}>
        {immersive ? null : groupId === undefined ? (
          <BottomNav groupId={undefined} manages={false} />
        ) : (
          /* First in the DOM: it is the side rail on wide screens, and fixed to the bottom on phones. */
          <GroupNav groupId={groupId} playerId={viewer.playerId} />
        )}
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
      {pathname.endsWith('/placar') ? null : <HistoryNoticeBar />}
    </>
  )
}

function GroupNav({
  groupId,
  playerId,
}: {
  groupId: NonNullable<ReturnType<typeof useHomeGroupId>>
  playerId: ReturnType<typeof useViewer>['playerId']
}) {
  const { standing } = useStanding(groupId, playerId)
  return <BottomNav groupId={groupId} manages={standing === 'admin'} />
}
