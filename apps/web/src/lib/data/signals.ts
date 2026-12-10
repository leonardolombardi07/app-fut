import { resourceNames, type ResourceName } from '@repo/domain'
import { z } from 'zod'
import { refresh } from './collections'
import { prototypeEnabled } from './prototype'
import { apiFetch, changeCursor, moveCursor, signedIn } from './real-api'
import { changesPath } from '@repo/domain/wire'

/*
 * Realtime (architecture.md 9): a signal names the resources that changed and
 * carries no data. The prototype uses a BroadcastChannel (this browser's other
 * tabs); the real API polls the change feed, an interim step (docs/backend.md
 * "Shape"). Only `subscribe` knows which.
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

const Feed = z.object({ seq: z.number().int(), epoch: z.string().optional(), changed: Signal })

/** How often the feed is asked: someone signed in may be at a game; a visitor reads a table. */
const signedInEvery = 1_500
const visitorEvery = 5_000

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
  /** Over the API's budget for the feed (429): no asking before this moment. */
  let quietUntil = 0
  async function ask(): Promise<void> {
    /* Nothing until a first list says where the store was; nothing while nobody looks. */
    const since = changeCursor()
    if (asking || stopped || document.hidden || since === undefined) return
    if (Date.now() < quietUntil) return
    asking = true
    let again = false
    try {
      const response = await apiFetch(`${changesPath}?since=${String(since)}`)
      if (response.status === 429) quietUntil = Date.now() + waitAsked(response) * 1000
      const feed = response.ok ? Feed.safeParse(await response.json()) : undefined
      if (feed?.success === true) {
        /* A list lowered the cursor meanwhile: this answer starts too late to be used. */
        if (moveCursor(since, feed.data.seq)) {
          const heard = feed.data.epoch
          const restored = epoch !== undefined && heard !== undefined && heard !== epoch
          epoch = heard ?? epoch
          if (restored) onChange(resourceNames)
          else if (feed.data.changed.length > 0) onChange(feed.data.changed)
        } else again = true
      }
    } catch {
      /* Offline or a broken answer: the next turn asks again from the same point. */
    } finally {
      asking = false
    }
    if (again) await ask()
  }
  function askNow() {
    void ask()
  }
  const timer = window.setInterval(askNow, signedIn() ? signedInEvery : visitorEvery)
  /* Back on screen: at once, not at the next turn. */
  document.addEventListener('visibilitychange', askNow)
  return function unsubscribe() {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', askNow)
  }
}

function subscribe(onChange: (changed: readonly ResourceName[]) => void): () => void {
  if (!prototypeEnabled) return subscribeToFeed(onChange)
  function receive(message: MessageEvent<unknown>) {
    const signal = Signal.safeParse(message.data)
    if (signal.success) onChange(signal.data)
  }
  const shared = openChannel()
  shared.addEventListener('message', receive)
  return function unsubscribe() {
    shared.removeEventListener('message', receive)
  }
}

/** Signals this close together are one refresh. */
const gatherFor = 60

let listening = false

/**
 * Safe to call many times. It must run before the first read (`warm`,
 * `DataBoundary`, `DataGate`), so nothing that changes while loading is missed.
 */
export function startRealtime(): void {
  /* Rendering on the server has nobody to hear from. */
  if (listening || typeof window === 'undefined') return
  listening = true
  const changed = new Set<ResourceName>()
  let timer: number | undefined
  subscribe((resources) => {
    for (const resource of resources) changed.add(resource)
    timer ??= window.setTimeout(() => {
      timer = undefined
      const names = [...changed]
      changed.clear()
      /* A failed read keeps what is shown; the next signal or command reads again. */
      refresh(names).catch(() => undefined)
    }, gatherFor)
  })
}

/* A hot reload makes this module again: the old one must stop listening. */
import.meta.hot?.dispose(() => {
  channel?.close()
})
