import { Minus, Plus } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/*
 * How big the board is drawn (C7.2.2): a view of this person on this device,
 * like what the cards show, kept for every board (a pelada's and a
 * championship's) and never part of the teams. It scales the board alone:
 * the page, its header and the toolbar keep their size.
 */

/** The steps, in percent. A few, so each is a class (`board-zoom-*` in styles.css). */
export const zoomSteps = [70, 80, 90, 100, 110, 125] as const
export type BoardZoom = (typeof zoomSteps)[number]

const normal: BoardZoom = 100

/** The class that scales a board's content; none at 100%. */
export const zoomClass: Record<BoardZoom, string | undefined> = {
  70: 'board-zoom-70',
  80: 'board-zoom-80',
  90: 'board-zoom-90',
  100: undefined,
  110: 'board-zoom-110',
  125: 'board-zoom-125',
}

const storageKey = 'board:zoom'
const listeners = new Set<() => void>()

function read(): BoardZoom {
  const raw = Number(window.localStorage.getItem(storageKey))
  /* Anything but a step (nothing kept, or something else wrote the key) is the usual size. */
  return zoomSteps.find((step) => step === raw) ?? normal
}

function onServer(): BoardZoom {
  return normal
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useBoardZoom(): BoardZoom {
  return useSyncExternalStore(subscribe, read, onServer)
}

function setBoardZoom(next: BoardZoom): void {
  if (next === normal) window.localStorage.removeItem(storageKey)
  else window.localStorage.setItem(storageKey, String(next))
  for (const listener of listeners) listener()
}

const buttonClass =
  'inline-flex size-9 items-center justify-center rounded-full text-text-muted hover:bg-surface hover:text-text disabled:pointer-events-none disabled:opacity-40'

/**
 * Zoom out, back to 100% and zoom in, quiet in the board's header: muted
 * icons, and the percentage only says so when it is not the usual size.
 * From tablet width up: a phone shows a column at a time and has its own
 * pinch, and the toolbar has no row to spare there.
 */
export function ZoomControls() {
  const intl = useIntl()
  const zoom = useBoardZoom()
  const at = zoomSteps.indexOf(zoom)
  const smaller = zoomSteps[at - 1]
  const larger = zoomSteps[at + 1]
  const outLabel = intl.formatMessage({ id: 'board.zoom.out' })
  const inLabel = intl.formatMessage({ id: 'board.zoom.in' })
  const resetLabel = intl.formatMessage({ id: 'board.zoom.reset' })
  return (
    <div
      role="group"
      aria-label={intl.formatMessage({ id: 'board.zoom' })}
      className="flex items-center max-md:hidden"
      data-testid="board-zoom"
    >
      <Tooltip label={outLabel}>
        <button
          type="button"
          aria-label={outLabel}
          disabled={smaller === undefined}
          className={buttonClass}
          data-testid="board-zoom-out"
          onClick={() => {
            if (smaller !== undefined) setBoardZoom(smaller)
          }}
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
      </Tooltip>
      <Tooltip label={resetLabel}>
        <button
          type="button"
          disabled={zoom === normal}
          className={cn(
            'inline-flex h-9 min-w-11 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums hover:bg-surface disabled:pointer-events-none',
            zoom === normal ? 'text-text-muted' : 'text-text',
          )}
          data-testid="board-zoom-reset"
          onClick={() => {
            setBoardZoom(normal)
          }}
        >
          <FormattedMessage id="board.zoom.value" values={{ percent: zoom / 100 }} />
          <span className="sr-only">
            {space}
            <FormattedMessage id="board.zoom.reset.hint" />
          </span>
        </button>
      </Tooltip>
      <Tooltip label={inLabel}>
        <button
          type="button"
          aria-label={inLabel}
          disabled={larger === undefined}
          className={buttonClass}
          data-testid="board-zoom-in"
          onClick={() => {
            if (larger !== undefined) setBoardZoom(larger)
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </Tooltip>
    </div>
  )
}
