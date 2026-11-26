import { Outlet, createFileRoute, useLocation } from '@tanstack/react-router'
import { DataGate, useHomeGroupId, useViewer } from '@/lib/data'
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
        {/* First in the DOM: it is the side rail on wide screens, and fixed to the bottom on phones. */}
        {immersive ? null : <BottomNav groupId={groupId} />}
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
      {pathname.endsWith('/placar') ? null : <HistoryNoticeBar />}
    </>
  )
}
