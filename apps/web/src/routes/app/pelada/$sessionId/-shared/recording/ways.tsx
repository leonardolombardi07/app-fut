import { type MessageKey } from '@repo/i18n'
import { ChevronRight, Swords, type LucideIcon } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/**
 * The look of a shortcut way of logging (the day's total, a score, one
 * event, the live board): smaller than "Nova partida" and under it, for a
 * `button` or a router `Link` alike.
 */
export const shortcutClass = cn(
  'flex min-h-14 w-full min-w-0 items-center gap-2.5 rounded-xl border border-border px-3 py-2 text-left hover:bg-surface-muted',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
)

/** What a shortcut says: its icon and name, and in small type what it takes. */
export function Shortcut({
  icon: Icon,
  titleId,
  hintId,
}: {
  icon: LucideIcon
  titleId: MessageKey
  hintId?: MessageKey
}) {
  return (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          <FormattedMessage id={titleId} />
        </span>
        {hintId === undefined ? null : (
          <span className="block text-xs text-text-muted">
            <FormattedMessage id={hintId} />
          </span>
        )}
      </span>
    </>
  )
}

/**
 * "Nova partida": the way of logging a pelada that leads wherever a match is
 * added (C15.11). The whole match, with who played and every line, is the
 * record the stats are best built on, so it is first, larger and in the
 * action's colour, and the quicker ways sit under it as shortcuts. `quiet`
 * keeps it outlined where the screen's main action is already another one,
 * so a card never holds two filled buttons.
 */
export function NewMatchWay({
  onClick,
  quiet = false,
  className,
}: {
  onClick: () => void
  quiet?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      data-testid="way-match"
      className={cn(
        'flex min-h-20 w-full min-w-0 items-center gap-3 rounded-2xl p-4 text-left',
        'transition-transform active:scale-98',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
        quiet ? 'border-2 border-action hover:bg-surface-muted' : 'bg-action text-on-action',
        className,
      )}
      onClick={onClick}
    >
      <Swords aria-hidden="true" className={cn('size-7 shrink-0', quiet && 'text-action')} />
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-semibold">
          <FormattedMessage id="matches.way.match" />
        </span>
        <span className={cn('block text-sm', quiet ? 'text-text-muted' : 'opacity-90')}>
          <FormattedMessage id="matches.way.match.hint" />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
    </button>
  )
}
