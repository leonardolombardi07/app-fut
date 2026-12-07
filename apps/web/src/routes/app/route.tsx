import { type GroupId, type PlayerId } from '@repo/domain'
import { Outlet, createFileRoute, redirect, useLocation, useParams } from '@tanstack/react-router'
import { Suspense } from 'react'
import { ToastAnchor } from '@/components/ui/toast'
import {
  DataBoundary,
  useLoadGrace,
  useGroupIdBehind,
  useHomeGroupId,
  useMembershipsOf,
  useViewer,
} from '@/lib/data'
import { useAppTheme } from '@/lib/theme'
import { PeekHost } from './-shared/player-peek'
import { SkeletonFor } from './-shared/screen-skeleton'
import { BottomNav } from './-route/bottom-nav'
import { AppSkeleton, RailSkeleton } from './-route/shell-skeleton'
import { useHistoryTrail } from './-shared/history-trail'
import { pageHead } from '@/lib/head'
import { prototypeEnabled } from '@/lib/data/prototype'
import { cookieValue, returnCookieText, returnPath, viewerCookie } from '@/lib/data/wire'

/* Signed-in area. Client-rendered during the mock phase: data lives in the browser. */
export const Route = createFileRoute('/app')({
  head: () => pageHead({ hidden: true }),
  ssr: false,
  /*
   * With the real API the app is for someone signed in: anyone else is told
   * how to get in. Only the page can tell (the cookie), and only these two
   * small files are needed for it in the first script.
   */
  beforeLoad: () => {
    if (prototypeEnabled || typeof document === 'undefined') return
    if (cookieValue(document.cookie, viewerCookie) === undefined) {
      /* Back to this page once signed in (`/entrar/pronto` reads it). */
      const { pathname, search, hash } = window.location
      const back = returnPath(`${pathname}${search}${hash}`)
      if (back !== undefined) document.cookie = returnCookieText(back)
      throw redirect({ to: '/entrar' })
    }
  },
  /*
   * Not awaited, and imported on demand: the data starts loading beside the
   * screen's code instead of after it has rendered, and the data layer stays
   * out of the first script, which every public page loads too.
   */
  loader: () => {
    void import('@/lib/data/warm').then((module) => {
      module.warm()
    })
  },
  component: AppLayout,
})

function AppLayout() {
  useAppTheme()
  /* Outside the data's boundary, so no step is missed while the shell loads. */
  useHistoryTrail()
  const pathname = useLocation({ select: (location) => location.pathname })
  return (
    /*
     * Progressive: the shell shows once its own reads are in, and each screen
     * once its are, behind a skeleton shaped like it (its route's own
     * Suspense, else the one around the outlet below).
     */
    <DataBoundary fallback={<AppSkeleton pathname={pathname} immersive={isImmersive(pathname)} />}>
      <Shell />
    </DataBoundary>
  )
}

/* The session-day board and the scoreboard own the whole screen. */
function isImmersive(pathname: string): boolean {
  return pathname.endsWith('/campo') || pathname.endsWith('/placar')
}

/**
 * The group the navigation is about. The screen decides: a group's own
 * screens name it in the address, and an open pelada or championship belongs
 * to one. Only the viewer's own groups count; on any other screen (the
 * person's own, or another group's page) it is the group they were last in.
 */
function useShownGroupId(viewerId: PlayerId): GroupId | undefined {
  const params = useParams({ strict: false })
  const memberships = useMembershipsOf(viewerId)
  const last = useHomeGroupId(viewerId)
  const behind = useGroupIdBehind(params.sessionId, params.competitionId)
  const onScreen = params.groupId ?? behind
  return memberships.some((membership) => membership.groupId === onScreen) ? onScreen : last
}

function Shell() {
  useLoadGrace()
  const viewer = useViewer()
  const groupId = useShownGroupId(viewer.playerId)
  const pathname = useLocation({ select: (location) => location.pathname })
  const immersive = isImmersive(pathname)

  return (
    <>
      {/*
       * A row on wide screens, also where the screen owns the window: a column may open beside it.
       * The page never scrolls sideways: a carousel scrolls inside itself. Clipping here is only the
       * guard behind that rule (positioned, so it also clips what is absolutely placed without a
       * positioned parent); what sticks out is fixed where it is.
       */}
      <div className="relative min-h-dvh w-full overflow-x-clip bg-surface md:flex">
        {/* First in the DOM: it is the side rail on wide screens, and fixed to the bottom on phones. */}
        {immersive ? null : (
          <Suspense fallback={<RailSkeleton />}>
            <BottomNav viewerId={viewer.playerId} groupId={groupId} />
          </Suspense>
        )}
        {/* A player opened from any screen shows beside it, or over it where it owns the window. */}
        <PeekHost groupId={groupId} full={immersive}>
          <div className="min-w-0 flex-1">
            {/* Toasts sit at the top of the screen's own column, clear of the rail and a side panel. */}
            <ToastAnchor at="sticky" />
            <Suspense fallback={<SkeletonFor pathname={pathname} />}>
              <Outlet />
            </Suspense>
          </div>
        </PeekHost>
      </div>
    </>
  )
}
