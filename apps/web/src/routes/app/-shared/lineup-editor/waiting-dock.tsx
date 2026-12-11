import { ChevronDown, PanelLeft, PanelTop, UserPlus } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

/**
 * A strip when narrow, a column beside the pitches when wide unless the person
 * keeps it a row (`row`): one list laid out by classes alone, so nothing is
 * re-parented and a marker pressed in it keeps its drag. Someone let go here
 * leaves their team.
 */
export function WaitingDock({
  count,
  open,
  onToggle,
  listId,
  dropKey,
  over,
  children,
  onMoveHere,
  add,
  onParticipants,
  row,
  onLayout,
}: {
  /** A row above the pitches at every width, so they take the whole width. */
  row: boolean
  /** Switches between the row and the column; offered only where the column fits. */
  onLayout: () => void
  count: number
  open: boolean
  onToggle: () => void
  listId: string
  /** What a drag reads to know it is over the people waiting. Absent for who only looks. */
  dropKey: string | undefined
  over: boolean
  /** A list item per person waiting. */
  children: ReactNode
  /** With someone of a team selected: sends them here. */
  onMoveHere?: (() => void) | undefined
  add?: ReactNode
  onParticipants?: (() => void) | undefined
}) {
  const intl = useIntl()
  const participants = intl.formatMessage({ id: 'board.participants' })
  const layoutLabel = intl.formatMessage({
    id: row ? 'board.waiting.asColumn' : 'board.waiting.asRow',
  })
  return (
    <section
      aria-label={intl.formatMessage({ id: 'board.waiting' })}
      data-drop={dropKey}
      data-testid="board-waiting"
      className={cn(
        /* Edge to edge on a phone, as a bar pinned under a header is. */
        'sticky top-0 z-10 flex flex-wrap items-stretch gap-1 p-1.5 shadow-md max-md:-mx-4 md:rounded-2xl',
        !row &&
          '@4xl/lineup:max-h-beside @4xl/lineup:w-64 @4xl/lineup:shrink-0 @4xl/lineup:flex-col @4xl/lineup:flex-nowrap @4xl/lineup:p-2 @4xl/lineup:shadow-none',
        over ? 'bg-drop' : 'bg-surface-muted',
      )}
    >
      <h3
        className={cn(
          'flex shrink-0',
          !row && '@4xl/lineup:w-full',
          open ? 'w-16' : 'min-w-0 flex-1',
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          data-testid="board-waiting-toggle"
          className={cn(
            'flex min-h-11 w-full items-center gap-1.5 rounded-xl px-2 hover:bg-surface',
            !row && '@4xl/lineup:min-h-9 @4xl/lineup:flex-row @4xl/lineup:justify-start',
            open && 'flex-col justify-center gap-0.5 px-1',
            open && !row && '@4xl/lineup:gap-1.5 @4xl/lineup:px-2',
          )}
          onClick={onToggle}
        >
          {/* The name is the whole phrase; what shows is the same words, set in two sizes. */}
          <span className="sr-only">
            <FormattedMessage id="board.waiting.count" values={{ count }} />
          </span>
          <span aria-hidden="true" className="font-display text-2xl leading-none">
            {count}
          </span>
          <span aria-hidden="true" className="text-xs font-semibold">
            <FormattedMessage id="board.waiting.word" />
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 transition-transform',
              !row && '@4xl/lineup:ml-auto',
              open ? 'rotate-180' : 'ml-auto',
            )}
          />
        </button>
      </h3>

      {onMoveHere ? (
        <button
          type="button"
          data-testid="move-to-waiting"
          className={cn(
            'min-h-11 shrink-0 rounded-xl border-2 border-dashed border-text px-2 text-xs font-semibold',
            !row && '@4xl/lineup:w-full @4xl/lineup:text-sm',
            open ? 'w-20' : 'w-auto',
          )}
          onClick={onMoveHere}
        >
          <FormattedMessage id="board.move.waiting" />
        </button>
      ) : null}

      {!open ? null : count === 0 ? (
        <p
          id={listId}
          className={cn(
            'flex min-w-0 flex-1 items-center px-1 text-xs text-text-muted',
            !row && '@4xl/lineup:flex-initial @4xl/lineup:text-sm',
          )}
        >
          <FormattedMessage
            id={dropKey === undefined ? 'board.waiting.none' : 'board.waiting.empty'}
          />
        </p>
      ) : (
        <ul
          id={listId}
          data-scroll-x
          data-scroll-y
          className={cn(
            /* The row's padding is room for a marker's border: a box that scrolls one way clips the other. */
            'scroll-thin flex min-w-0 flex-1 gap-1 overflow-x-auto py-0.5',
            !row &&
              '@4xl/lineup:grid @4xl/lineup:min-h-0 @4xl/lineup:flex-initial @4xl/lineup:grid-cols-3 @4xl/lineup:overflow-x-visible @4xl/lineup:overflow-y-auto',
          )}
        >
          {children}
        </ul>
      )}

      {/* Under the row in a strip, and not on a phone, where a pinned bar has to stay short. */}
      {open && add !== undefined && add !== null ? (
        <div
          className={cn(
            'order-last basis-full max-md:hidden',
            !row && '@4xl/lineup:order-none @4xl/lineup:basis-auto',
          )}
        >
          {add}
        </div>
      ) : null}

      {/* Only where a column beside the pitches fits: narrower, it is always a row. */}
      <Tooltip label={layoutLabel}>
        <button
          type="button"
          data-testid="board-waiting-layout"
          aria-label={layoutLabel}
          className={cn(
            'hidden min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-text-muted hover:bg-surface hover:text-text @4xl/lineup:flex',
            row ? 'w-10' : '@4xl/lineup:w-full @4xl/lineup:justify-start @4xl/lineup:px-3',
          )}
          onClick={onLayout}
        >
          {row ? (
            <PanelLeft aria-hidden="true" className="size-4 shrink-0" />
          ) : (
            <PanelTop aria-hidden="true" className="size-4 shrink-0" />
          )}
          {row ? null : <span aria-hidden="true">{layoutLabel}</span>}
        </button>
      </Tooltip>

      {onParticipants === undefined ? null : (
        <Tooltip label={participants}>
          <button
            type="button"
            data-testid="board-participants"
            className={cn(
              'flex min-h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-text-muted hover:bg-surface hover:text-text',
              !row &&
                '@4xl/lineup:min-h-10 @4xl/lineup:w-full @4xl/lineup:justify-start @4xl/lineup:px-3',
            )}
            onClick={onParticipants}
          >
            <UserPlus aria-hidden="true" className="size-4 shrink-0" />
            <span className={cn('sr-only', !row && '@4xl/lineup:not-sr-only')}>{participants}</span>
          </button>
        </Tooltip>
      )}
    </section>
  )
}

export function WaitingDockItem({ children, row }: { children: ReactNode; row: boolean }) {
  return (
    <li
      className={cn(
        'flex w-16 shrink-0 justify-center',
        !row && '@4xl/lineup:w-auto @4xl/lineup:min-w-0',
      )}
    >
      {children}
    </li>
  )
}
