import { CircleAlert, Trash2, X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

/*
 * Where a toast sits. One rule for every viewport: at the top of whatever the
 * person is working in, in the middle of it.
 *
 * - On a screen: the top of the screen's own column. So it is never over the
 *   bottom navigation of a phone, the main action in the thumb zone (Dia do
 *   jogo's goal and "Encerrar jogo" buttons), a floating button or a sticky
 *   bar; and with the rail and a side panel open on a wide window it is
 *   centred on the screen between them, not on the window.
 * - In a sheet or a drawer: under its header, inside it. So it is never over
 *   the footer's actions nor the close button, it is where the eyes are, and
 *   pressing it is not a press outside the modal, which would close it.
 * - Where neither is there (a public page): the top of the window.
 *
 * A place says "toasts go here" by rendering `ToastAnchor`; the one mounted
 * last (the sheet opened over the screen) wins.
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

/** Marks where toasts show while this is mounted. It takes no room. */
export function ToastAnchor({ at = 'flow' }: { at?: keyof typeof anchorAt }) {
  return (
    <div
      ref={register}
      data-toast-anchor={at}
      className={cn('pointer-events-none z-60 h-0', anchorAt[at])}
    />
  )
}

/**
 * Puts its children where toasts go now. Always mounted by whoever shows
 * toasts, so a screen reader hears what is put into it.
 */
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

type ToastProps = {
  /**
   * `danger`: something failed, said at once (`role="alert"`). `removed`:
   * something was taken away and may be put back, said politely.
   */
  tone: 'danger' | 'removed'
  children: ReactNode
  /** The one thing to do about it, e.g. "Desfazer". Its press also closes the toast. */
  action?: { label: string; onClick: () => void }
  /** How long it stays, in milliseconds. It waits while pointed at or focused. */
  duration: number
  labels: { dismiss: string }
  onDismiss: () => void
  testId?: string
}

/**
 * One line that reports what just happened, with at most one action. Base
 * register, never playful: it speaks of failures and of things taken away.
 * Give it a `key` that changes with each new toast, so its time starts again.
 */
export function Toast({ tone, children, action, duration, labels, onDismiss, testId }: ToastProps) {
  /* It waits while someone is pointing at it or has focus in it. */
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = window.setTimeout(onDismiss, duration)
    return function unmount() {
      window.clearTimeout(timer)
    }
  }, [held, duration, onDismiss])

  const Icon = tone === 'danger' ? CircleAlert : Trash2
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      data-testid={testId}
      className={cn(
        'pointer-events-auto flex min-h-12 w-full max-w-sm items-center gap-2 rounded-xl border-2 bg-surface py-1 pr-1 pl-3 text-text shadow-lg',
        tone === 'danger' ? 'border-danger' : 'border-border',
      )}
      onPointerEnter={() => {
        setHeld(true)
      }}
      onPointerLeave={() => {
        setHeld(false)
      }}
      onFocus={() => {
        setHeld(true)
      }}
      onBlur={() => {
        setHeld(false)
      }}
    >
      <Icon
        aria-hidden="true"
        className={cn('size-5 shrink-0', tone === 'danger' ? 'text-danger' : 'text-text-muted')}
      />
      <p className="min-w-0 flex-1 py-1 text-sm font-semibold">{children}</p>
      {action === undefined ? null : (
        <button
          type="button"
          data-testid="toast-action"
          className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold underline hover:bg-surface-muted"
          onClick={() => {
            action.onClick()
            onDismiss()
          }}
        >
          {action.label}
        </button>
      )}
      <IconButton label={labels.dismiss} data-testid="toast-dismiss" onClick={onDismiss}>
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  )
}
