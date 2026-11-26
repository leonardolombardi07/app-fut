import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'

/*
 * A column at one side of the caixa, as in Splitwise: closable and resizable by
 * its inner edge, by pointer or keyboard. A closed pane leaves no strip behind:
 * the main column takes the whole width and its header carries the button that
 * opens the pane again (`PaneOpener`). Width and whether it is open are
 * remembered per side. Desktop only; phones use sheets and tabs instead.
 */

const step = 16

type Side = 'left' | 'right'

function read(key: string): string | null {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
}

function keyOf(side: Side): string {
  return `caixa:pane:${side}`
}

/** Whether the pane at `side` is open, remembered across visits. */
export function usePaneOpen(side: Side): [boolean, (open: boolean) => void] {
  const key = `${keyOf(side)}:open`
  const [open, setOpen] = useState(() => read(key) !== '0')
  useEffect(() => {
    window.localStorage.setItem(key, open ? '1' : '0')
  }, [key, open])
  return [open, setOpen]
}

/** The button, in the main column's header, that opens a closed pane. */
export function PaneOpener({
  side,
  label,
  onOpen,
  testId,
}: {
  side: Side
  label: string
  onOpen: () => void
  testId: string
}) {
  const OpenIcon = side === 'left' ? PanelLeftOpen : PanelRightOpen
  return (
    <IconButton label={label} onClick={onOpen} data-testid={`${testId}-open`} className="shrink-0">
      <OpenIcon aria-hidden="true" />
    </IconButton>
  )
}

export function Pane({
  side,
  title,
  labels,
  least,
  initial,
  most,
  onClose,
  children,
  testId,
}: {
  side: Side
  title: string
  labels: { close: string; resize: string }
  /** Pixels. */
  least: number
  initial: number
  most: number
  onClose: () => void
  children: ReactNode
  testId: string
}) {
  const key = keyOf(side)
  const panel = useRef<HTMLElement>(null)
  const drag = useRef<{ startX: number; startWidth: number } | null>(null)
  const [width, setWidth] = useState(() => {
    const stored = Number(read(`${key}:width`))
    return Number.isFinite(stored) && stored > 0 ? Math.min(most, Math.max(least, stored)) : initial
  })

  function clamp(next: number): number {
    return Math.min(most, Math.max(least, Math.round(next)))
  }

  /*
   * The width follows the pointer, so it cannot be a class: it is the one value
   * set on the element directly, as in the side panel.
   */
  useLayoutEffect(() => {
    panel.current?.style.setProperty('width', `${String(width)}px`)
  }, [width])

  function commit(next: number) {
    const fitted = clamp(next)
    setWidth(fitted)
    window.localStorage.setItem(`${key}:width`, String(fitted))
  }

  /* Moving away from the panel's own side widens it. */
  const direction = side === 'left' ? 1 : -1

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startWidth: width }
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start) return
    setWidth(clamp(start.startWidth + direction * (event.clientX - start.startX)))
  }
  function onPointerUp() {
    if (!drag.current) return
    drag.current = null
    commit(width)
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const by = (event.shiftKey ? step * 4 : step) * direction
    const moves: Record<string, () => number> = {
      ArrowRight: () => width + by,
      ArrowLeft: () => width - by,
      Home: () => least,
      End: () => most,
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    commit(move())
  }

  const CloseIcon = side === 'left' ? PanelLeftClose : PanelRightClose
  const close = (
    <IconButton label={labels.close} onClick={onClose} data-testid={`${testId}-close`}>
      <CloseIcon aria-hidden="true" />
    </IconButton>
  )

  const handle = (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={labels.resize}
      aria-valuemin={least}
      aria-valuemax={most}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => {
        commit(initial)
      }}
      onKeyDown={onKeyDown}
      data-testid={`${testId}-resize`}
      className={cn(
        'group relative w-2 shrink-0 cursor-col-resize touch-none focus-visible:outline-2 focus-visible:outline-action',
        side === 'left' ? '-mr-1' : '-ml-1',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-y-0 w-px bg-border transition-colors group-hover:w-0.5 group-hover:bg-action group-focus-visible:w-0.5 group-focus-visible:bg-action',
          side === 'left' ? 'right-1' : 'left-1',
        )}
      />
    </div>
  )

  return (
    <aside ref={panel} aria-label={title} data-testid={testId} className="flex shrink-0 bg-surface">
      {side === 'right' ? handle : null}
      <div className="flex min-w-0 flex-1 flex-col">
        {/*
         * As tall as the main column's bar, with the close button at the pane's
         * outer edge: exactly where the opener appears once it is closed.
         */}
        <div className="flex shrink-0 items-start gap-2 border-b border-border px-2 py-1.5">
          {side === 'left' ? close : null}
          <h2 className="flex min-h-11 min-w-0 flex-1 items-center px-2 text-sm font-semibold tracking-wide text-text-muted uppercase">
            <span className="truncate">{title}</span>
          </h2>
          {side === 'right' ? close : null}
        </div>
        {/* The title row stays put, with its close button; only the content scrolls. */}
        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
          {children}
        </div>
      </div>
      {side === 'left' ? handle : null}
    </aside>
  )
}
