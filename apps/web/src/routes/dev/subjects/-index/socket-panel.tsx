import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { fakeVendorDrops, setFakeVendorDrops } from '@/lib/data/fake-vendor'
import { onSocketState, socketState } from '@/lib/data/live'
import { peekTally } from '@/lib/data/subjects/counters'

/*
 * Dev-only (section 17, "A deaf socket"): the vendor's socket as this tab
 * sees it, and the fake vendor's drop switch. On a local run with
 * `SIGNALS=fake`: drop publishes, change something in another tab, and this
 * tab finds its socket deaf and polls fast; stop dropping, change again, and
 * it trusts the socket once more.
 */

function noSocket(): 'none' {
  return 'none'
}

const explained = {
  none: 'No socket: the poll keeps its fast pace while the page is in use.',
  open: 'Socket open and telling: the poll is only the fallback, once a minute while the page is in use.',
  deaf: 'Socket open but deaf: the poll is back at its fast pace, while the page is in use, until the socket tells something.',
} as const

export function SocketPanel() {
  const state = useSyncExternalStore(onSocketState, socketState, noSocket)
  const [drops, setDrops] = useState(fakeVendorDrops)
  /* Read on each render: the state changes when a deaf socket is counted. */
  const deafCount = peekTally().deaf

  return (
    <section className="flex flex-col gap-2 @container">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Live socket</h2>
      <div className="flex flex-col gap-3 @md:flex-row @md:items-center @md:justify-between">
        <p className="text-sm" data-testid="socket-state" data-state={state}>
          {explained[state]} Found deaf {deafCount} times on this page.
        </p>
        <Button
          variant="secondary"
          data-testid="socket-drop"
          aria-pressed={drops}
          onClick={() => {
            setFakeVendorDrops(!drops)
            setDrops(!drops)
          }}
        >
          {drops ? 'Fake vendor drops publishes: stop' : 'Make the fake vendor drop publishes'}
        </Button>
      </div>
    </section>
  )
}
