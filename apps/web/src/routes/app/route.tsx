import { Outlet, createFileRoute, useLocation } from '@tanstack/react-router'
import { DataGate, useHomeGroupId, useViewer } from '@/lib/data'
import { useAppTheme } from '@/lib/theme'
import { BottomNav } from './-route/bottom-nav'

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
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const { pathname } = useLocation()
  /* The session-day board is used one-handed on court: it owns the whole screen. */
  const immersive = pathname.endsWith('/quadra') || pathname.endsWith('/placar')

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md bg-surface md:flex md:max-w-4xl">
      {/* First in the DOM: it is the side rail on wide screens, and fixed to the bottom on phones. */}
      {immersive ? null : <BottomNav groupId={groupId} />}
      <div className={immersive ? 'min-w-0 flex-1' : 'min-w-0 flex-1 md:max-w-2xl'}>
        <Outlet />
      </div>
    </div>
  )
}
