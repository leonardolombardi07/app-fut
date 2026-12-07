import { planOf, type Match } from '@repo/domain'
import { CalendarClock, CalendarX2 } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { scheduleLabel } from '../../../-shared/game-menu'

/** The pinned bar's room at the end of the page, so nothing ends under it. */
export const mainActionRoom = 'max-md:pb-24'

/**
 * The page's one main action: pinned to the bottom on a phone, in reach of a
 * thumb (the game page has no bottom bar for it to cover); in place from a
 * tablet up.
 */
export function MainAction({ children }: { children: ReactNode }) {
  return (
    <div
      className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-border max-md:bg-surface max-md:px-4 max-md:pt-3 max-md:pb-safe"
      data-testid="game-main-action"
    >
      {children}
    </div>
  )
}

/**
 * When and where a game not yet played is, for an organizer: the date, time
 * and court with "Reagendar" beside them, or "Sem data" (or why it was
 * postponed) while the page's main action is "Agendar".
 */
export function When({
  match,
  court,
  onSchedule,
}: {
  match: Match
  court: string | undefined
  /** Opens the scheduling sheet; with no date the page's main action does it. */
  onSchedule: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const plan = planOf(match)
  const label = intl.formatMessage({ id: scheduleLabel(match) })

  if (match.scheduledAt !== undefined) {
    return (
      <div
        className="flex min-h-11 items-center justify-center gap-2 text-sm"
        data-testid="game-when"
      >
        <CalendarClock aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
        <p className="min-w-0 font-semibold">
          {format.shortDay(match.scheduledAt)}
          {dot}
          {format.time(match.scheduledAt)}
          {court === undefined ? null : (
            <span className="font-normal text-text-muted">
              {dot}
              {court}
            </span>
          )}
        </p>
        <IconButton label={label} data-testid="game-schedule" onClick={onSchedule}>
          <CalendarClock aria-hidden="true" />
        </IconButton>
      </div>
    )
  }

  const title = intl.formatMessage({ id: 'game.noDate' })
  return (
    <div
      className="flex min-h-11 items-center justify-center gap-2 text-sm"
      data-testid="game-when"
    >
      {plan.postponed === null ? (
        <CalendarClock aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
      ) : (
        <CalendarX2 aria-hidden="true" className="size-4 shrink-0 text-warning" />
      )}
      <p className={cn('min-w-0 font-semibold', plan.postponed !== null && 'text-warning')}>
        {plan.postponed === null ? (
          title
        ) : (
          <FormattedMessage id="game.postponed" values={{ reason: plan.postponed }} />
        )}
        {court === undefined ? null : (
          <span className="font-normal text-text-muted">
            {dot}
            {court}
          </span>
        )}
      </p>
      <FieldHelp label={title} help={intl.formatMessage({ id: 'game.page.unscheduled.help' })} />
    </div>
  )
}
