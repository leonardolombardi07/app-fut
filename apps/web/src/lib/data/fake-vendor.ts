import { Signal } from '@repo/domain'
import { z } from 'zod'

/*
 * The fake vendor's page side, for local runs and proofs only. The API
 * answers `vendor: 'fake'` only off production (`apps/api/src/signals.ts`,
 * `adapter`) and keeps what it publishes in its own process, where no page
 * can hear it. So on this machine the tabs of one browser stand in for the
 * vendor: a tab whose command was answered tells the others over a
 * `BroadcastChannel`, as the vendor would carry the API's publish (a stand-in
 * at the page's edge, not the vendor: nothing is cut by channel, since every
 * tab of a browser is the same person). The drop switch (`/dev/subjects`)
 * loses every publish, as a vendor refusing the API's key would, while
 * subscribing still works: the deaf socket of section 17.
 */

const channelName = 'fake-vendor'
const dropKey = 'fake-vendor:drop'
const Signals = z.array(Signal)

let channel: BroadcastChannel | undefined
/** This page's own listeners: the vendor carries a write back to the page that made it too. */
const listeners = new Set<(signal: Signal) => void>()

function openChannel(): BroadcastChannel {
  channel ??= new BroadcastChannel(channelName)
  return channel
}

/** Whether the fake vendor loses every publish, in every tab of this browser. */
export function fakeVendorDrops(): boolean {
  try {
    return localStorage.getItem(dropKey) === '1'
  } catch {
    return false
  }
}

export function setFakeVendorDrops(drop: boolean): void {
  try {
    if (drop) localStorage.setItem(dropKey, '1')
    else localStorage.removeItem(dropKey)
  } catch {
    /* No storage: the switch stays off. */
  }
}

/** What the API published for this page's own write, carried to the other tabs unless dropped. */
export function fakePublish(signals: readonly Signal[]): void {
  if (listeners.size === 0 || signals.length === 0 || fakeVendorDrops()) return
  openChannel().postMessage(signals)
  const own = [...listeners]
  setTimeout(() => {
    for (const signal of signals) for (const listener of own) listener(signal)
  }, 0)
}

/** Listen as a subscribed socket would; answers how to stop. */
export function listenToFakeVendor(listener: (signal: Signal) => void): () => void {
  listeners.add(listener)
  /* A channel never delivers to the object that posted: this page's own are told by `fakePublish`. */
  const shared = openChannel()
  function receive(message: MessageEvent<unknown>) {
    const parsed = Signals.safeParse(message.data)
    if (!parsed.success) return
    for (const one of parsed.data) listener(one)
  }
  shared.addEventListener('message', receive)
  return function stop() {
    listeners.delete(listener)
    shared.removeEventListener('message', receive)
  }
}
