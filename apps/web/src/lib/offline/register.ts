import { currentPlayerId } from '@/lib/data/persona'
import { reportCaught } from '@/lib/telemetry'
import { forgetHeld, liveDayHeld, onHeldDays, tellHeld } from './held-days'
import { askStatus, tell } from './link'
import { onQueueSummary, queueCounted, queueSummary, startQueueSummary } from './queue-summary'

/*
 * Registers the offline worker and keeps it told (docs/design/offline-day.md).
 * Loaded on demand by the `/app` layout of a real production build, once the
 * page is idle: nothing of it is in the first script, and `pnpm dev` and the
 * prototype never run it (there `/sw.js` is the worker that retires).
 */

const workerUrl = '/sw.js'
/** The signed-in area only: public pages are never answered by the worker. */
const scope = '/app'

/** A page back in front after this long away is an open: a release set aside may take over. */
const awayMs = 30 * 60_000
/** The browser checks for a new worker at each navigation; a page left open asks this often. */
const checkEveryMs = 60 * 60_000
/** A page left open asks this often whether the server still serves a worker. */
const lookEveryMs = 5 * 60_000

const signOutPath = '/sair'

let started = false

/** Whether something would be lost or interrupted by a release taking over now. */
function busy(): boolean {
  return liveDayHeld(currentPlayerId()) || queueSummary().waiting > 0
}

function tellBusy(): void {
  const { waiting, notSent } = queueSummary()
  /* What is owed is said only once the outbox was read: a guess of "nothing" could cost an action. */
  tell({
    kind: 'busy',
    busy: busy(),
    ...(queueCounted() ? { owed: waiting + notSent > 0 } : {}),
  })
}

/**
 * The way back (docs/design/offline-day.md, "When the server goes back"): a
 * server rolled back to a build without a worker cannot tell the device, so
 * the worker asks. It does at every navigation; a page that stays open asks
 * for it here, and none of this waits on the registration.
 */
function watchServer(): void {
  function look(): void {
    if (navigator.onLine && !document.hidden) tell({ kind: 'look' })
  }
  window.addEventListener('online', look)
  document.addEventListener('visibilitychange', look)
  window.setInterval(look, lookEveryMs)
}

/** Load the page again so the release set aside answers, if there is one and nothing is under way. */
async function takeIfAside(): Promise<void> {
  if (!navigator.onLine || busy()) return
  const status = await askStatus()
  if (status?.aside === null || status?.aside === undefined) return
  tell({ kind: 'leaving' })
  window.location.reload()
}

function watch(registration: ServiceWorkerRegistration): void {
  let hiddenAt: number | undefined
  let checkedAt = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt
    hiddenAt = undefined
    if (away >= awayMs) {
      void takeIfAside()
      return
    }
    if (Date.now() - checkedAt >= checkEveryMs) {
      checkedAt = Date.now()
      registration.update().catch(() => undefined)
    }
  })
  /* A face or a file that failed for want of a signal is asked again. */
  window.addEventListener('online', () => {
    tellHeld(currentPlayerId())
  })
  /*
   * Signing out is a link to `/sair`, in more than one screen: the faces kept
   * for the account go before the page leaves (the worker finishes on its own).
   */
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement)) return
      if (new URL(link.href).pathname === signOutPath) forgetHeld(currentPlayerId())
    },
    { capture: true },
  )
}

export function startOffline(): void {
  if (started || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  started = true
  watchServer()
  navigator.serviceWorker
    .register(workerUrl, { scope, updateViaCache: 'none' })
    .then((registration) => {
      watch(registration)
      onHeldDays(tellBusy)
      onQueueSummary(tellBusy)
      startQueueSummary(currentPlayerId())
      tellBusy()
      tellHeld(currentPlayerId())
    })
    .catch(reportCaught)
}
