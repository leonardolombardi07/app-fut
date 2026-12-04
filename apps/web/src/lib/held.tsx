import { useLayoutEffect, useRef, type ReactNode } from 'react'

/**
 * Keeps showing what was last drawn while `pending`, instead of `children`.
 *
 * For a view whose next state is drawn in the background (`useDeferredValue`):
 * the urgent render, the one that answers the press, hands back the very
 * elements already on screen, so React skips that whole subtree and the
 * press is answered at once. The background render then draws `children`.
 * Nothing is lost: that render reads everything afresh.
 */
export function Held({ pending, children }: { pending: boolean; children: ReactNode }) {
  const shown = useRef(children)
  /* Only what was committed: a background render that was thrown away never shows. */
  useLayoutEffect(() => {
    if (!pending) shown.current = children
  })
  return pending ? shown.current : children
}
