import { type MouseEvent, type TouchEvent } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/** How far one key press or menu choice widens or narrows a column. */
export const widthStep = 24

/**
 * The edge of a column, to drag wider or narrower. Dragging is a shortcut: the
 * arrow keys do the same once it has focus, Home puts the width back, and the
 * column menu offers both for touch. Told only what it needs, so any table's
 * features fit.
 */
export function ResizeHandle({
  label,
  testId,
  size,
  minSize,
  maxSize,
  resizing,
  onDrag,
  onResizeBy,
  onReset,
}: {
  /** The column's name. */
  label: string
  testId: string
  size: number
  minSize: number | undefined
  maxSize: number | undefined
  resizing: boolean
  /** TanStack's resize handler for the header. */
  onDrag: (event: MouseEvent | TouchEvent) => void
  onResizeBy: (by: number) => void
  onReset: () => void
}) {
  const intl = useIntl()
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={intl.formatMessage({ id: 'attribute.table.column.width' }, { column: label })}
      aria-valuenow={size}
      aria-valuemin={minSize}
      aria-valuemax={maxSize}
      tabIndex={0}
      data-testid={testId}
      onMouseDown={onDrag}
      onTouchStart={onDrag}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key === 'Home') {
          event.preventDefault()
          onReset()
          return
        }
        const by =
          event.key === 'ArrowRight' ? widthStep : event.key === 'ArrowLeft' ? -widthStep : 0
        if (by === 0) return
        event.preventDefault()
        onResizeBy(by)
      }}
      className="group/resize absolute inset-y-0 -right-2 z-1 flex w-4 cursor-col-resize touch-none justify-center select-none focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className={cn(
          'my-2 w-0.5 rounded-full transition-colors group-hover/resize:bg-text-muted group-focus-visible/resize:bg-action',
          resizing ? 'bg-action' : 'bg-border',
        )}
      />
    </div>
  )
}
