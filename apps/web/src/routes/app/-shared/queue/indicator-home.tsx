import { createContext, use } from 'react'

/*
 * Where the queue indicator sits on a screen that has no free corner
 * (docs/design/offline-day.md, section 6). It floats over the page's lower
 * edge everywhere else; on the board that edge is the goal buttons, the very
 * thing pressed with no connection, so the board's header offers it a place
 * and the layout draws it there, small.
 */

type SetHome = (element: HTMLElement | null) => void

const IndicatorHomeContext = createContext<SetHome | undefined>(undefined)

export const IndicatorHomeProvider = IndicatorHomeContext.Provider

/** A place in a screen's header for the queue indicator; empty while nothing waits. */
export function QueueIndicatorHome() {
  const setHome = use(IndicatorHomeContext)
  return <div ref={setHome} className="contents" data-testid="queue-indicator-home" />
}
