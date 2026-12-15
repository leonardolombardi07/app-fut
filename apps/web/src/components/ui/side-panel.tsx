import { ArrowLeft, X } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { useSideDock } from '@/lib/side-dock'
import { Button } from './button'
import { IconButton } from './icon-button'
import { Sheet } from './sheet'
import { TitleLoading } from './skeleton'

/* On a desktop a column that leaves the list usable; below that width a sheet. */

const split = '(min-width: 64rem)'
const storageKey = 'panel:width'
/** In pixels. */
const least = 320
const initial = 448
const step = 16

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(split)
  media.addEventListener('change', listener)
  return function unsubscribe() {
    media.removeEventListener('change', listener)
  }
}

function isSplit(): boolean {
  return window.matchMedia(split).matches
}

/** The list beside it keeps at least 40% of the room they share. */
function most(room: number): number {
  return Math.max(least, Math.round(room * 0.6))
}

/** The room it gets is applied when shown. */
function storedWidth(): number {
  if (typeof window === 'undefined') return initial
  const value = Number(window.localStorage.getItem(storageKey))
  return Number.isFinite(value) && value >= least ? Math.round(value) : initial
}

type SidePanelProps = {
  open: boolean
  onClose: () => void
  /** `undefined` while what names it loads: a bar holds its place. */
  title: string | undefined
  kicker?: string
  actions?: ReactNode
  /** The way back to a view this one is stacked over. The panel stays open. */
  back?: { label: string; onBack: () => void }
  labels: {
    close: string
    resize: string
  }
  children: ReactNode
  footer?: ReactNode
  testId?: string
  fill?: 'viewport' | 'parent'
}

/** What the column shares the room with: the scrolling column beside the dock, or its parent. */
function roomOf(panel: HTMLElement, dock: HTMLElement | null): number {
  if (dock !== null && panel.parentElement === dock) {
    const list = dock.previousElementSibling
    return (list instanceof HTMLElement ? list.offsetWidth : 0) + panel.offsetWidth
  }
  return panel.parentElement?.clientWidth ?? Number.POSITIVE_INFINITY
}

/** A screen asks so that gathering several things to compare does not open a sheet at every tap. */
export function useSplitView(): boolean {
  return useSyncExternalStore(subscribe, isSplit, () => true)
}

export function SidePanel(props: SidePanelProps) {
  const split = useSplitView()
  /* Inside a box of its own (a demo, a pane) it is always a column: a sheet would cover the page. */
  return split || props.fill === 'parent' ? <Column {...props} /> : <AsSheet {...props} />
}

function AsSheet({
  open,
  onClose,
  title,
  kicker,
  actions,
  back,
  labels,
  children,
  footer,
  testId,
}: SidePanelProps) {
  return (
    <Sheet
      openOver
      {...(kicker === undefined ? {} : { kicker })}
      {...(actions === undefined ? {} : { actions })}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      labels={{ close: labels.close }}
      {...(footer === undefined ? {} : { footer })}
    >
      <div data-testid={testId} className="@container flex flex-col gap-4">
        {/* A sheet's header has no room for it: the way back leads the body instead. */}
        {back === undefined ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 self-start"
            onClick={back.onBack}
            data-testid="side-panel-back"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </Button>
        )}
        {children}
      </div>
    </Sheet>
  )
}

function Column({
  open,
  onClose,
  title,
  kicker,
  actions,
  back,
  labels,
  children,
  footer,
  testId,
  fill = 'viewport',
}: SidePanelProps) {
  const panel = useRef<HTMLElement>(null)
  const dock = useSideDock()
  /* Docked only where it fills the window; inside a box of its own it stays there. */
  const docked = fill === 'viewport' ? dock : null
  const heading = useRef<HTMLHeadingElement>(null)
  const [width, setWidth] = useState(storedWidth)
  /* The room the panel shares with the list: its parent, which a side rail may already narrow. */
  const [room, setRoom] = useState(Number.POSITIVE_INFINITY)
  const drag = useRef<{ startX: number; startWidth: number } | null>(null)
  const max = most(room)
  const shown = Math.min(Math.max(width, least), max)

  useLayoutEffect(() => {
    const element = panel.current
    const parent = element?.parentElement
    if (!open || !element || !parent) return
    /* Docked, the dock has no box of its own: the scrolling column beside it changes instead. */
    const watched = parent === docked ? parent.previousElementSibling : parent
    if (watched === null) return
    const observer = new ResizeObserver(() => {
      setRoom(roomOf(element, docked))
    })
    observer.observe(watched)
    setRoom(roomOf(element, docked))
    return function stop() {
      observer.disconnect()
    }
  }, [open, docked])

  /* The width follows the pointer, so it cannot be a class: it is set on the element. */
  useLayoutEffect(() => {
    panel.current?.style.setProperty('width', `${String(shown)}px`)
  }, [shown, open])

  /* Only opening moves focus, so a keyboard lands on what it asked for. */
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open && !wasOpen.current) heading.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])

  function fit(next: number): number {
    return Math.min(max, Math.max(least, Math.round(next)))
  }

  function commit(next: number) {
    const fitted = fit(next)
    setWidth(fitted)
    window.localStorage.setItem(storageKey, String(fitted))
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startWidth: shown }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start) return
    /* The handle is on the left edge: moving left widens. */
    setWidth(fit(start.startWidth + start.startX - event.clientX))
  }

  function onPointerUp() {
    if (!drag.current) return
    drag.current = null
    commit(width)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const by = event.shiftKey ? step * 4 : step
    const moves: Record<string, () => number> = {
      ArrowLeft: () => shown + by,
      ArrowRight: () => shown - by,
      Home: () => least,
      End: () => max,
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    commit(move())
  }

  if (!open) return null
  const column = (
    <aside
      ref={panel}
      aria-labelledby="side-panel-title"
      data-testid={testId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
      className={cn(
        'flex shrink-0 border-l border-border bg-surface',
        fill === 'viewport' ? 'sticky top-0 h-dvh' : 'h-full',
      )}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={labels.resize}
        aria-valuemin={least}
        aria-valuemax={max}
        aria-valuenow={shown}
        tabIndex={0}
        data-testid="side-panel-resize"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          commit(initial)
        }}
        onKeyDown={onKeyDown}
        className={cn(
          'group relative -ml-1 w-2 shrink-0 cursor-col-resize touch-none',
          'focus-visible:outline-2 focus-visible:outline-action',
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-1 w-px bg-border transition-colors group-hover:w-0.5 group-hover:bg-action group-focus-visible:w-0.5 group-focus-visible:bg-action"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className={cn(
            'flex min-h-16 items-center gap-2 border-b border-border',
            back === undefined ? 'px-4' : 'pr-4 pl-2',
          )}
        >
          {back === undefined ? null : (
            <IconButton label={back.label} onClick={back.onBack} data-testid="side-panel-back">
              <ArrowLeft aria-hidden="true" />
            </IconButton>
          )}
          <div className="min-w-0 flex-1">
            {kicker === undefined ? null : (
              <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                {kicker}
              </p>
            )}
            <h2
              ref={heading}
              id="side-panel-title"
              tabIndex={-1}
              className="truncate text-lg font-semibold focus:outline-none"
            >
              {title ?? <TitleLoading />}
            </h2>
          </div>
          {actions}
          <IconButton label={labels.close} onClick={onClose} data-testid="side-panel-close">
            <X aria-hidden="true" />
          </IconButton>
        </div>
        {/* Positioned, so what is absolutely placed inside (screen-reader text) scrolls with it instead of the page. */}
        <div className="scroll-thin @container relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {children}
        </div>
        {footer === undefined ? null : (
          <div className="border-t border-border px-4 py-3">{footer}</div>
        )}
      </div>
    </aside>
  )
  return docked === null ? column : createPortal(column, docked)
}
