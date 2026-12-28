import { ChangeFeed, resourceNames, type ResourceName } from '@repo/domain'
import { z } from 'zod'
import { askAgain } from './named-queries'
import { heard as heardMoved, heardEverything, liveSocketTells, pollAnswered } from './live'
import { startLiveSocket } from './live-socket'
import { inUse, onReturn, restAfter, restTurn, watchTouches } from './pace'
import { prototypeEnabled } from './prototype'
import { apiFetch, changeCursor, moveCursor, publicChannelQuery, signedIn } from './real-api'
import { changesPath, feedVersion, feedVersionParam } from '@repo/domain/wire'

/*
 * Realtime (architecture.md 9): a signal names the resources that changed and
 * carries no data. The prototype uses a BroadcastChannel (this browser's other
 * tabs); with the real API a live socket (AppSync Events in production,
 * docs/backend.md "Signals") says when to ask the change feed, and polling
 * the feed is the fallback. Only `subscribe` knows which.
 */

const channelName = 'mock:signals'
const Signal = z.array(z.enum(resourceNames))

let channel: BroadcastChannel | undefined

/**
 * One object for both directions: a channel never delivers to the object that
 * posted, so a tab does not read again after each of its own optimistic writes.
 */
function openChannel(): BroadcastChannel {
  channel ??= new BroadcastChannel(channelName)
  return channel
}

export function publishSignal(changed: readonly ResourceName[]): void {
  openChannel().postMessage(changed)
}

/** Signals this close together are one refresh, and one ask of the feed. */
const gatherFor = 60

/** How often the feed is asked: someone signed in may be at a game; a visitor reads a table. */
const signedInEvery = 1_500
const visitorEvery = 5_000
/** While a vendor's socket is open and telling, the poll is only its fallback (data-loading.md section 17). */
const fallbackEvery = 60_000
/** At rest, asks that failed in a row before the next one waits for the page's next turn. */
const quickTriesAtRest = 5

/**
 * The seconds a 429 asks to wait (`Retry-After`), between one and five
 * minutes: the feed is silent meanwhile, with no notice, and what changed is
 * heard at the first ask after, since the cursor has not moved.
 */
function waitAsked(response: Response): number {
  const header = response.headers.get('retry-after')
  const asked = header === null ? Number.NaN : Number(header)
  return Number.isFinite(asked) ? Math.min(300, Math.max(1, asked)) : 60
}

/** The longest a failing feed waits between two asks (data-loading.md section 7, "backoff on errors"). */
const longestBackoff = 60_000

/**
 * After `failures` asks in a row that failed (offline, a 5xx, a broken
 * answer), how long to wait: doubling from the usual turn, at most a minute.
 */
function backoffAfter(failures: number, every: number): number {
  if (failures <= 0) return 0
  return Math.min(longestBackoff, every * 2 ** failures)
}

/**
 * It never names what this page wrote itself (the server leaves out changes
 * by the same client id), so an optimistic command is not read back.
 */
function subscribeToFeed(onChange: (changed: readonly ResourceName[]) => void): () => void {
  let asking = false
  let stopped = false
  /*
   * The store's timeline, as first heard. It changes when the store was
   * restored to an earlier moment: whatever this page read since then may be
   * gone, whatever the cursor says, so everything is read again.
   */
  let epoch: string | undefined
  /** Over the API's budget for the feed (429), or failing: no asking before this moment. */
  let quietUntil = 0
  /** Asks in a row that failed: each one waits longer before the next (`backoffAfter`). */
  let failures = 0
  /** When the feed was last asked: `due` counts from it. */
  let askedAt = 0
  /** When the feed last said that something this page hears moved. */
  let movedAt = Number.NEGATIVE_INFINITY
  /** A signal came while the feed was being asked: that answer may predate it, so ask once more. */
  let askAfter = false
  const every = signedIn() ? signedInEvery : visitorEvery
  /**
   * Whether the timer asks now (section 17, "The poll by subject, and its
   * pace"). At rest, what moved brings the usual pace back only where no
   * socket tells of the next move.
   */
  function due(now: number): boolean {
    const tells = liveSocketTells()
    if (inUse()) return !tells || now - askedAt >= fallbackEvery
    if (failures > 0 && failures <= quickTriesAtRest) return true
    if (!tells && now - movedAt < restAfter) return true
    return restTurn(now) !== restTurn(askedAt)
  }
  async function ask(forced = false): Promise<void> {
    /* Nothing until a first list says where the store was; nothing while nobody looks. */
    const since = changeCursor()
    if (asking && forced) askAfter = true
    if (asking || stopped || document.hidden || since === undefined) return
    if (Date.now() < quietUntil) return
    if (!forced && !due(Date.now())) return
    askedAt = Date.now()
    const asked = askedAt
    asking = true
    let again = false
    try {
      const response = await apiFetch(
        `${changesPath}?since=${String(since)}&${feedVersionParam}=${String(feedVersion)}${publicChannelQuery('&')}`,
      )
      if (response.status === 429) quietUntil = Date.now() + waitAsked(response) * 1000
      const feed = response.ok ? ChangeFeed.safeParse(await response.json()) : undefined
      /* A refusal over the budget waits as it asked; any other failure backs off. */
      if (feed?.success === true || response.status === 429) failures = 0
      else failed()
      if (feed?.success === true) {
        /* A list lowered the cursor meanwhile: this answer starts too late to be used. */
        if (moveCursor(since, feed.data.seq)) {
          const heard = feed.data.epoch
          const restored = epoch !== undefined && heard !== undefined && heard !== epoch
          epoch = heard ?? epoch
          /* An API from before subjects names no `moved`: the resources' names say it. */
          const said = feed.data.moved ?? feed.data.changed
          if (restored || feed.data.everything === true || said.length > 0) movedAt = Date.now()
          if (restored) {
            onChange(resourceNames)
            heardEverything()
            pollAnswered(asked, feed.data.seq, undefined)
          } else {
            if (feed.data.changed.length > 0) onChange(feed.data.changed)
            /* The store cannot say what moved since this cursor; an API from before subjects says neither. */
            if (feed.data.everything === true) heardEverything()
            else if (feed.data.moved !== undefined) heardMoved(feed.data.moved)
            /* Whether the socket told what this answer found (a deaf socket, section 17). */
            pollAnswered(
              asked,
              feed.data.seq,
              feed.data.everything === true ? undefined : feed.data.moved,
            )
          }
        } else again = true
      }
    } catch {
      /* Offline or a broken answer: a later turn asks again from the same point. */
      failed()
    } finally {
      asking = false
    }
    if (askAfter) {
      askAfter = false
      again = true
    }
    if (again) await ask(true)
  }
  function failed() {
    failures += 1
    quietUntil = Math.max(quietUntil, Date.now() + backoffAfter(failures, every))
  }
  function askNow() {
    void ask()
  }
  function backOnScreen() {
    /* Back on screen or back online is a reconnect: at once, whatever the backoff said. */
    if (!document.hidden && failures > 0) quietUntil = 0
    void ask(true)
  }
  /* Signals within `gatherFor` of each other are one ask. */
  let signalTimer: number | undefined
  function askOnSignal() {
    signalTimer ??= window.setTimeout(() => {
      signalTimer = undefined
      void ask(true)
    }, gatherFor)
  }
  startLiveSocket(askOnSignal)
  const timer = window.setInterval(askNow, every)
  /* Back on screen: at once, not at the next turn. */
  document.addEventListener('visibilitychange', backOnScreen)
  window.addEventListener('online', backOnScreen)
  /* Touched again after a rest: the same. */
  onReturn(backOnScreen)
  return function unsubscribe() {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', backOnScreen)
    window.removeEventListener('online', backOnScreen)
  }
}

function subscribe(onChange: (changed: readonly ResourceName[]) => void): () => void {
  if (!prototypeEnabled) return subscribeToFeed(onChange)
  function receive(message: MessageEvent<unknown>) {
    const signal = Signal.safeParse(message.data)
    if (!signal.success) return
    onChange(signal.data)
    /* Another tab's mock wrote: this tab's subject log does not know what moved. */
    heardEverything()
  }
  const shared = openChannel()
  shared.addEventListener('message', receive)
  return function unsubscribe() {
    shared.removeEventListener('message', receive)
  }
}

let listening = false

/**
 * Safe to call many times. It must run before the first read (`warm`,
 * `DataBoundary`, `DataGate`), so nothing that changes while loading is missed.
 */
export function startRealtime(): void {
  /* Rendering on the server has nobody to hear from. */
  if (listening || typeof window === 'undefined') return
  listening = true
  /* Before any other listener of the tab coming back: that is a touch too. */
  watchTouches()
  const changed = new Set<ResourceName>()
  let timer: number | undefined
  subscribe((resources) => {
    for (const resource of resources) changed.add(resource)
    timer ??= window.setTimeout(() => {
      timer = undefined
      const names = [...changed]
      changed.clear()
      /*
       * A failed read keeps what is shown; the next signal or command reads
       * again. Every source here tells the subjects too (`heard`, or
       * `heardEverything` for another tab's mock): a tagged answer waits for those.
       */
      askAgain(names, true).catch(() => undefined)
    }, gatherFor)
  })
}

/* A hot reload makes this module again: the old one must stop listening. */
import.meta.hot?.dispose(() => {
  channel?.close()
})
