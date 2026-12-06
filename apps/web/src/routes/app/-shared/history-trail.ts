import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'

/*
 * Where each step of this tab's history is, by the router's index, so a
 * pelada's or a championship's back arrow can leave it in one step: back to
 * the last page outside it, however many of its own pages were opened since
 * (C10.2). The browser does not tell a page what is behind it, so the app
 * writes it down as it goes. Kept per tab, like the history itself, so it
 * holds across a reload.
 */

const storageKey = 'ui:trail'

/** The path at each index; an index never seen (a page before the app) is outside every area. */
const Trail = z.array(z.tuple([z.number().int().nonnegative(), z.string()]))

function readTrail(): Map<number, string> {
  try {
    const parsed = Trail.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? '[]'))
    return new Map(parsed.success ? parsed.data : [])
  } catch {
    return new Map()
  }
}

function writeTrail(trail: Map<number, string>): void {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify([...trail]))
  } catch {
    /* Storage full or refused: the arrow falls back to its link. */
  }
}

/**
 * Writes down every step of the tab's history while the signed-in app is
 * open. A new step forgets the ones after it, as the browser does.
 */
export function useHistoryTrail(): void {
  const router = useRouter()
  useEffect(() => {
    function record(index: number, pathname: string, pushed: boolean): void {
      const trail = readTrail()
      if (pushed) {
        for (const at of trail.keys()) if (at > index) trail.delete(at)
      }
      trail.set(index, pathname)
      writeTrail(trail)
    }
    const { location } = router.history
    record(location.state.__TSR_index, location.pathname, false)
    return router.history.subscribe(({ location: next, action }) => {
      record(next.state.__TSR_index, next.pathname, action.type === 'PUSH')
    })
  }, [router])
}

/**
 * An area is a path and everything under it; written with a trailing `/`, it
 * is only what is under it, such as every team page of a day but not the
 * board above them.
 */
function inside(pathname: string, area: string): boolean {
  if (area.endsWith('/')) return pathname.startsWith(area) && pathname.length > area.length
  return pathname === area || pathname.startsWith(`${area}/`)
}

/**
 * How many steps back the last page outside `area` is (a negative number for
 * `history.go`), or `undefined` when every earlier step is inside it, as on a
 * link opened in a fresh tab.
 */
export function stepsOut(area: string, index: number): number | undefined {
  const trail = readTrail()
  for (let at = index - 1; at >= 0; at -= 1) {
    const pathname = trail.get(at)
    if (pathname === undefined || !inside(pathname, area)) return at - index
  }
  return undefined
}
