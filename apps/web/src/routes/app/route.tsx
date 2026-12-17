import { type GroupId, type PlayerId } from '@repo/domain'
import { Outlet, createFileRoute, redirect, useLocation, useParams } from '@tanstack/react-router'
import { Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ToastAnchor } from '@/lib/toast-region'
import {
  useOwnSubjects,
  DataBoundary,
  readAheadAround,
  PageGroup,
  useGroupIdBehind,
  useHomeGroupId,
  useMembershipsOf,
  useViewer,
} from '@/lib/data'
import { SideDock } from '@/lib/side-dock'
import { useAppTheme } from '@/lib/theme'
import { watchPageKeys } from './-shared/page-scroll'
import { PeekHost } from './-shared/player-peek'
import { SkeletonFor } from './-shared/screen-skeleton'
import { BottomNav } from './-route/bottom-nav'
import { PageClock } from './-route/page-clock'
import { QueueIndicator } from './-route/queue-indicator'
import { UploadsIndicator } from './-route/uploads-indicator'
import { AppSkeleton, RailSkeleton, skeletonDrawnFor } from './-route/shell-skeleton'
import { useHistoryTrail } from './-shared/history-trail'
import { IndicatorHomeProvider } from './-shared/queue/indicator-home'
import { pageHead } from '@/lib/head'
import { sharedPreviewOf } from '../__root'
import { appCard } from '@/lib/link-preview/cards'
import { currentPlayerId } from '@/lib/data/account'
import { prototypeEnabled } from '@/lib/data/prototype'
import { heldDays, onHeldDays } from '@/lib/offline/held-days'
import { cookieValue, returnCookieText, returnPath, viewerCookie } from '@repo/domain/wire'

/*
 * Signed-in area, rendered in the browser only: its data and the viewer's cookie are read there.
 * So the server answers every address under it with this head alone, and a
 * link pasted in a chat gets the card of the kind of screen it leads to (a
 * scoreboard, a caixa), told from the address: nothing of the screen itself,
 * but for a pelada's own screen, whose day, time and place the root asks for.
 * In the browser each screen's own head then names it in the tab.
 */
/** The longest the layout waits for the device's kept answers. */
const keptAnswersWaitMs = 300

export const Route = createFileRoute('/app')({
  head: ({ matches }) =>
    pageHead({
      hidden: true,
      card: appCard(matches.at(-1)?.pathname ?? '/app'),
      /* A pelada's screen: when and where, which the root asked the server for. */
      shared: sharedPreviewOf(matches),
    }),
  ssr: false,
  /* Only the page can tell (the cookie), and only these two small files are needed for it in the first script. */
  beforeLoad: () => {
    if (prototypeEnabled || typeof document === 'undefined') return
    if (cookieValue(document.cookie, viewerCookie) === undefined) {
      /* Back to this page once signed in (`/entrar/pronto` reads it). */
      const { pathname, search, hash } = window.location
      const back = returnPath(`${pathname}${search}${hash}`)
      if (back !== undefined)
        document.cookie = returnCookieText(back, window.location.protocol === 'https:')
      throw redirect({ to: '/entrar' })
    }
  },
  /*
   * Not awaited, and imported on demand: the data starts loading beside the
   * screen's code, and the data layer stays out of the first script.
   */
  loader: async () => {
    void import('@/lib/data/warm').then((module) => {
      module.warm()
    })
    if (prototypeEnabled || typeof document === 'undefined') return
    /*
     * The keeper of this device's answers listens before any screen asks: an
     * answer that landed first would not be kept, and the screen that asked it
     * would not open with no connection (seen on the group's home). Its code is
     * the data layer every screen here needs, so this holds nothing back.
     * Never the reason a page fails: without the keeper the screens ask as they did.
     */
    const keeper = await import('@/lib/offline/kept-answers').catch(() => undefined)
    if (keeper === undefined) return
    /*
     * Then the one thing waited for: the answers kept are put back before a
     * screen asks, or with no connection the screen would fail first. A read
     * of the device, bounded so a slow one never holds the app.
     */
    await Promise.race([
      keeper.startKeptAnswers(currentPlayerId()).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, keptAnswersWaitMs)),
    ])
  },
  component: AppLayout,
  /*
   * The server renders an `ssr: false` route's pending component in its place,
   * so the skeleton comes with the page itself and is drawn before any script
   * arrives; it stays until the route chain's code is in. Shown at once and
   * for no minimum, since it is the same skeleton `DataBoundary` shows next.
   */
  pendingComponent: AppPending,
  pendingMs: 0,
  pendingMinMs: 0,
})

function neverChanges(): () => void {
  return () => undefined
}

function AppPending() {
  const pathname = useLocation({ select: (location) => location.pathname })
  /*
   * Hydration draws what the document holds, then the address's own skeleton:
   * the page the offline worker serves was drawn for /app, whatever the address.
   */
  const drawn = useSyncExternalStore(
    neverChanges,
    () => pathname,
    () => skeletonDrawnFor() ?? pathname,
  )
  return <AppSkeleton pathname={drawn} immersive={isImmersive(drawn)} />
}

/*
 * The offline worker, in a real production build only (docs/design/offline-day.md):
 * the prototype's mock server is itself a service worker, and `pnpm dev` must
 * never be answered from a cache. Both tests are literals, so every other
 * build drops the import. Started when the page has nothing else to do.
 */
function useOfflineWorker(): void {
  useEffect(() => {
    if (!import.meta.env.PROD || import.meta.env.VITE_PROTOTYPE !== '0') return
    const timer = window.setTimeout(() => {
      void import('@/lib/offline/register').then((module) => {
        module.startOffline()
      })
    }, 2000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [])
}

/**
 * The days held on this device keep their rows (docs/design/offline-day.md,
 * section 5). The code that holds them starts the subject store, so it loads
 * only once a day is held.
 */
function useHeldDays(): void {
  useEffect(() => {
    const account = currentPlayerId()
    let letGo: (() => void) | undefined
    let gone = false
    let loading = false
    function start(): void {
      if (loading || heldDays(account).length === 0) return
      loading = true
      void import('@/lib/offline/hold-days').then((module) => {
        if (!gone) letGo = module.holdHeldDays(account)
      })
    }
    start()
    const stop = onHeldDays(start)
    return () => {
      gone = true
      stop()
      letGo?.()
    }
  }, [])
}

function AppLayout() {
  useAppTheme()
  useOfflineWorker()
  useHeldDays()
  /* Outside the data's boundary, so no step is missed while the shell loads. */
  useHistoryTrail()
  const pathname = useLocation({ select: (location) => location.pathname })
  return (
    <TooltipProvider>
      {/* The shell shows once its own reads are in, and each screen once its are. */}
      <DataBoundary
        fallback={<AppSkeleton pathname={pathname} immersive={isImmersive(pathname)} />}
      >
        <Shell />
      </DataBoundary>
    </TooltipProvider>
  )
}

/* The session-day board, the scoreboard and a player's retrospective own the whole screen. */
function isImmersive(pathname: string): boolean {
  return /\/(ao-vivo|placar|retrospectiva)$/.test(pathname)
}

/**
 * The group the navigation is about. Only the viewer's own groups count; on
 * any other screen it is the group they were last in.
 */
function useShownGroupId(viewerId: PlayerId, onScreen: GroupId | undefined): GroupId | undefined {
  const memberships = useMembershipsOf(viewerId, useOwnSubjects())
  const last = useHomeGroupId(viewerId)
  return memberships.some((membership) => membership.groupId === onScreen) ? onScreen : last
}

function Shell() {
  useEffect(watchPageKeys, [])
  const viewer = useViewer()
  const params = useParams({ strict: false })
  const behind = useGroupIdBehind(params.sessionId, params.competitionId)
  const groupId = useShownGroupId(viewer.playerId, params.groupId ?? behind)
  /* The days and championships the shown group's home most likely leads to, read while the page is idle. */
  useEffect(() => (groupId === undefined ? undefined : readAheadAround(groupId)), [groupId])
  /* A pelada's or championship's page: its group, or none for an open championship. */
  const pageGroup =
    params.sessionId === undefined && params.competitionId === undefined
      ? undefined
      : (behind ?? null)
  const pathname = useLocation({ select: (location) => location.pathname })
  /* A pelada or a group that is not there, or not the viewer's to see, says so inside the shell, with its way home. */
  const theirs =
    behind !== undefined || (params.groupId !== undefined && params.groupId === groupId)
  const immersive = isImmersive(pathname) && theirs
  const [dock, setDock] = useState<HTMLElement | null>(null)
  /* A screen's header may offer the queue indicator a place (the board: its lower edge is the goal buttons). */
  const [indicatorHome, setIndicatorHome] = useState<HTMLElement | null>(null)

  return (
    <>
      {/*
       * The page never scrolls sideways; clipping here is only the guard behind that rule
       * (positioned, so it also clips what is absolutely placed without a positioned parent).
       */}
      <div className="relative min-h-dvh w-full overflow-x-clip bg-surface md:flex md:h-dvh">
        {/* First in the DOM: it is the side rail on wide screens, and fixed to the bottom on phones. */}
        {immersive ? null : (
          <Suspense fallback={<RailSkeleton />}>
            <BottomNav viewerId={viewer.playerId} groupId={groupId} />
          </Suspense>
        )}
        {indicatorHome === null ? null : createPortal(<QueueIndicator compact />, indicatorHome)}
        <IndicatorHomeProvider value={setIndicatorHome}>
          <SideDock value={dock}>
            {/* Who the viewer is, on a pelada or championship and in its side panel, follows its group. */}
            <PageGroup value={pageGroup}>
              {/* So do the clock its times are shown on and the days they fall on. */}
              <PageClock groupId={params.groupId ?? behind} competitionId={params.competitionId}>
                <PeekHost groupId={groupId} full={immersive}>
                  {/* What scrolls from tablet width up; the router restores and resets it by this id. */}
                  <div
                    className="scroll-page min-w-0 flex-1"
                    data-shell-scroller=""
                    data-scroll-restoration-id="shell"
                  >
                    {/* Toasts sit at the top of the screen's own column, clear of the rail and a side panel. */}
                    <ToastAnchor at="sticky" />
                    <Suspense fallback={<SkeletonFor pathname={pathname} />}>
                      <Outlet />
                    </Suspense>
                  </div>
                  {/* A screen's own side panel docks here, beside the column, at the window's edge. */}
                  <div ref={setDock} className="contents" />
                </PeekHost>
              </PageClock>
            </PageGroup>
          </SideDock>
        </IndicatorHomeProvider>
        {/*
         * What is still on its way, on whichever screen the person went to
         * meanwhile: files, and actions made with no connection. One stack, so
         * the two never sit on each other; only the pills take a press.
         */}
        <div className="bottom-over-actions pointer-events-none fixed left-4 z-30 flex flex-col items-start gap-2 md:right-4 md:left-auto md:items-end">
          {indicatorHome === null ? <QueueIndicator /> : null}
          <UploadsIndicator />
        </div>
      </div>
    </>
  )
}
