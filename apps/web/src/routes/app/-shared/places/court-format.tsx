import { courtTeamSize, type Court, type GameFormat } from '@repo/domain'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { courtDetails } from './court-facts'
import { CourtFormat, FormatIcon } from './format-icon'

/**
 * The square that leads a court's row: its format's icon for now; the court's
 * own picture takes this place once courts have media.
 */
export function CourtTile({ format, className }: { format: GameFormat; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted',
        className,
      )}
    >
      <FormatIcon format={format} className="size-5" />
    </span>
  )
}

/**
 * A court in one line: the format (icon and name), how many a side as a fact of
 * its own, then the surface and the roof when known. `size` replaces the
 * court's own number, for a day that plays it with another.
 */
export function CourtSummary({
  court,
  size,
  className,
  testId,
}: {
  court: Court
  size?: number | undefined
  className?: string
  testId?: string
}) {
  const intl = useIntl()
  const rest = [
    intl.formatMessage({ id: 'venue.court.size' }, { size: size ?? courtTeamSize(court) }),
    ...courtDetails(intl, court),
  ].join(dot)
  return (
    <span
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-1 text-sm text-text-muted',
        className,
      )}
      data-testid={testId}
    >
      <CourtFormat format={court.format} />
      <span className="min-w-0">
        {dot}
        {rest}
      </span>
    </span>
  )
}
