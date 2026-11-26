import { resourceNames, type ResourceName } from '@repo/domain'
import { useEffect } from 'react'
import { z } from 'zod'
import { refresh } from './collections'

/*
 * Realtime, as docs/architecture.md section 9 has it: a signal says which
 * resources changed and never carries data. The client reads them again
 * through the API.
 *
 * Until the vendor is chosen a BroadcastChannel stands in, which reaches the
 * other tabs and windows of this browser. The real subscription replaces
 * `subscribe` and nothing else.
 */

const channelName = 'mock:signals'
const Signal = z.array(z.enum(resourceNames))

let channel: BroadcastChannel | undefined

/*
 * One object for both directions: a channel never delivers to the object that
 * posted, so a tab does not read again after each of its own optimistic writes.
 */
function openChannel(): BroadcastChannel {
  channel ??= new BroadcastChannel(channelName)
  return channel
}

/** The mock backend's `SignalPublisher`. */
export function publishSignal(changed: readonly ResourceName[]): void {
  openChannel().postMessage(changed)
}

function subscribe(onChange: (changed: readonly ResourceName[]) => void): () => void {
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

/** Keep this client up to date with everyone else's changes while mounted. */
export function useRealtime(): void {
  useEffect(() => {
    const changed = new Set<ResourceName>()
    let timer: number | undefined
    const stop = subscribe((resources) => {
      for (const resource of resources) changed.add(resource)
      timer ??= window.setTimeout(() => {
        timer = undefined
        const names = [...changed]
        changed.clear()
        /* A failed read keeps what is shown; the next signal or command reads again. */
        refresh(names).catch(() => undefined)
      }, gatherFor)
    })
    return function unmount() {
      stop()
      window.clearTimeout(timer)
    }
  }, [])
}
