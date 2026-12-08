import { PreviewCard } from '@base-ui/react/preview-card'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  Suspense,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react'

/** Milliseconds: a pointer passing over the rail, or on its way to a click, opens nothing. */
const openDelay = 700
const closeDelay = 200
/** Milliseconds a finger holds an item before its card opens instead of the link. */
const holdDelay = 450
/** Pixels a finger may drift while holding: more is a scroll. */
const holdSlop = 10
const gap = 12
/** Tailwind's `md`: below it the item is a tab of the phone's bar, which has no card. */
const railQuery = '(min-width: 48rem)'

/**
 * Clears the rail itself, not just the item: the item is inset by the rail's
 * padding, which differs between the open and the closed rail.
 */
function offsetFrom(trigger: HTMLElement | null): number {
  const rail = trigger?.closest('[data-rail]')
  if (trigger === null || rail === null || rail === undefined) return gap
  return rail.getBoundingClientRect().right - trigger.getBoundingClientRect().right + gap
}

function linksIn(popup: HTMLElement | null): HTMLElement[] {
  return popup === null ? [] : Array.from(popup.querySelectorAll<HTMLElement>('a[href], button'))
}

/**
 * Never the only way there: the item itself still leads to the full screen.
 * Its content mounts only while the card is open, so nothing is read for a
 * card nobody asked for.
 *
 * A mouse opens it by resting on the item, the keyboard by focusing it (the
 * right arrow then moves into the card, which is portaled out of the Tab
 * order), a finger by holding the item or, on an open rail, by the chevron
 * beside it.
 */
export function NavPreview({
  title,
  content,
  wide = false,
  fallback,
  expand,
  children,
}: {
  /** The area's name, which the closed rail shows nowhere else. */
  title: string
  content: () => ReactNode
  wide?: boolean
  fallback?: ReactNode
  /** The touch-only chevron's accessible name; without it there is none (a closed rail has no room). */
  expand?: string | undefined
  children: ReactElement<Record<string, unknown>>
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLAnchorElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const hold = useRef<{ timer: number; x: number; y: number }>(undefined)
  /* Set when a hold opened the card, so the click that ends it does not follow the link. */
  const held = useRef(false)

  function endHold() {
    if (hold.current !== undefined) window.clearTimeout(hold.current.timer)
    hold.current = undefined
  }

  function focusInside(which: 'first' | 'last') {
    /* The card mounts on open: wait a frame for its links. */
    window.requestAnimationFrame(() => {
      const links = linksIn(popup.current)
      /* A menu still loading has no links yet: the card itself takes focus, and ArrowDown finds them. */
      const target = (which === 'first' ? links[0] : links.at(-1)) ?? popup.current
      target?.focus()
    })
  }

  function onTriggerKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight') return
    event.preventDefault()
    setOpen(true)
    focusInside('first')
  }

  function onPopupKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const links = linksIn(popup.current)
    const at = links.findIndex((link) => link === document.activeElement)
    if (event.key === 'Escape' || event.key === 'ArrowLeft') {
      event.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      links[(at + step + links.length) % links.length]?.focus()
    }
  }

  function onPointerDown(event: PointerEvent) {
    held.current = false
    if (event.pointerType === 'mouse' || !window.matchMedia(railQuery).matches) return
    endHold()
    hold.current = {
      x: event.clientX,
      y: event.clientY,
      timer: window.setTimeout(() => {
        hold.current = undefined
        held.current = true
        setOpen(true)
      }, holdDelay),
    }
  }

  function onPointerMove(event: PointerEvent) {
    const start = hold.current
    if (start === undefined) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > holdSlop) endHold()
  }

  const card = (
    <PreviewCard.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
      }}
    >
      <PreviewCard.Trigger
        ref={trigger}
        render={children}
        delay={openDelay}
        closeDelay={closeDelay}
        onKeyDown={onTriggerKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onContextMenu={(event: { preventDefault: () => void }) => {
          if (held.current) event.preventDefault()
        }}
        onClick={(event: { preventDefault: () => void }) => {
          if (held.current) event.preventDefault()
          held.current = false
        }}
      />
      {expand === undefined ? null : (
        /* Touch only: a mouse rests on the item and a keyboard focuses it instead. */
        <button
          type="button"
          aria-label={expand}
          aria-expanded={open}
          aria-haspopup="true"
          data-testid="nav-preview-expand"
          onClick={() => {
            setOpen(true)
            focusInside('first')
          }}
          className="absolute inset-y-0 right-0 hidden w-11 items-center justify-center rounded-xl text-text-muted hover:bg-surface-muted hover:text-text pointer-coarse:md:flex"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      )}
      <PreviewCard.Portal>
        {/* Hidden below the rail's width: a mouse on a narrow window hovers the bar, which has no side to open to. */}
        <PreviewCard.Positioner
          side="right"
          align="start"
          sideOffset={() => offsetFrom(trigger.current)}
          className="z-50 hidden md:block"
        >
          <PreviewCard.Popup
            ref={popup}
            data-testid="nav-preview"
            tabIndex={-1}
            onKeyDown={onPopupKeyDown}
            /* A link chosen in it leads away: the card is not left over the next screen. */
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest('a[href]') !== null)
                setOpen(false)
            }}
            onBlur={(event) => {
              const next = event.relatedTarget
              if (next === null) return
              if (popup.current?.contains(next) === true || trigger.current === next) return
              setOpen(false)
            }}
            className={cn(
              'max-w-dvw rounded-xl border border-border bg-surface p-2 text-text shadow-lg outline-none',
              wide ? 'w-96' : 'w-80',
            )}
          >
            <p className="px-2 pt-1 pb-2 text-sm font-semibold">{title}</p>
            <Suspense
              fallback={
                fallback ?? (
                  <div className="mx-2 mb-2 h-24 animate-pulse rounded-lg bg-surface-muted" />
                )
              }
            >
              {content()}
            </Suspense>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  )
  /*
   * The chevron is placed over the item's end, so the item needs a box on the
   * rail; on a phone's bar the wrapper is no box at all and the item stays one
   * of the bar's tabs.
   */
  return expand === undefined ? (
    card
  ) : (
    <div className="contents md:relative md:flex md:flex-col">{card}</div>
  )
}
