import { useLayoutEffect, useRef, type ReactNode } from 'react'

/**
 * Keeps showing what was last drawn while `pending`, instead of `children`.
 * For a view drawn in the background (`useDeferredValue`): the urgent render
 * hands back the very elements already on screen, so React skips the subtree
 * and the press is answered at once.
 */
export function Held({ pending, children }: { pending: boolean; children: ReactNode }) {
  const shown = useRef(children)
  /* Only what was committed: a background render that was thrown away never shows. */
  useLayoutEffect(() => {
    if (!pending) shown.current = children
  })
  return pending ? shown.current : children
}
