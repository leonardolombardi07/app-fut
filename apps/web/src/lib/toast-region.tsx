import { useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'

/*
 * Apart from `Toast` so the root, on every page, holds only this: the toast
 * itself (its close button and that button's tooltip) loads when shown.
 */
/*
 * At the top of whatever the person is working in (architecture.md 19
 * "Toasts"); inside a sheet, so pressing it is not a press outside the modal,
 * which would close it. The `ToastAnchor` mounted last wins; with none, the
 * top of the window.
 */

const anchors: HTMLElement[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return function unsubscribe() {
    listeners.delete(listener)
  }
}

function register(element: HTMLElement | null): (() => void) | undefined {
  if (element === null) return undefined
  anchors.push(element)
  emit()
  return function unregister() {
    const at = anchors.indexOf(element)
    if (at !== -1) anchors.splice(at, 1)
    emit()
  }
}

const anchorAt = {
  /* Right under a header that does not scroll: a sheet's, a drawer's. */
  flow: 'relative',
  /* At the top of a page that scrolls under it: a screen's column. */
  sticky: 'sticky top-0',
  /* Over the top edge of a positioned box with no header to sit under: a full-screen view. */
  top: 'absolute inset-x-0 top-0',
}

export function ToastAnchor({ at = 'flow' }: { at?: keyof typeof anchorAt }) {
  return (
    <div
      ref={register}
      data-toast-anchor={at}
      className={cn('pointer-events-none z-60 h-0', anchorAt[at])}
    />
  )
}

/** Always mounted by whoever shows toasts, so a screen reader hears what is put into it. */
export function ToastRegion({ children }: { children: ReactNode }) {
  const anchor = useSyncExternalStore(
    subscribe,
    () => anchors.at(-1),
    () => undefined,
  )
  /* Portals need the document: nothing on the server, where there is no toast either. */
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  if (!mounted) return null
  return createPortal(
    <div
      className={cn(
        'pointer-events-none inset-x-3 top-3 z-60 flex justify-center',
        anchor === undefined ? 'fixed' : 'absolute',
      )}
    >
      {children}
    </div>,
    anchor ?? document.body,
  )
}
