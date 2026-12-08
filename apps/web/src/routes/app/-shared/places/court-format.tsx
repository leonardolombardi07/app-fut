import { courtTeamSize, type Court, type GameFormat } from '@repo/domain'
import { Fence, Trees, Warehouse, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { courtDetails } from './court-facts'

/*
 * A court's format always shows the same way: its own icon in its own colour,
 * the name beside it. Futsal is indoors, society is the fenced small pitch,
 * campo is the open field. Base register: these sit next to money and
 * bookings, so never volt.
 */

const icons: Record<GameFormat, LucideIcon> = {
  futsal: Warehouse,
  society: Fence,
  campo: Trees,
}

const tones: Record<GameFormat, string> = {
  futsal: 'text-format-futsal',
  society: 'text-format-society',
  campo: 'text-format-campo',
}

/**
 * The format's icon alone, decorative: the name must be said beside it or in a
 * label. `plain` takes the text's colour, for a filled (pressed) control.
 */
export function FormatIcon({
  format,
  plain = false,
  className,
}: {
  format: GameFormat
  plain?: boolean
  className?: string
}) {
  const Icon = icons[format]
  return (
    <Icon
      aria-hidden="true"
      className={cn('size-4 shrink-0', !plain && tones[format], className)}
    />
  )
}

/** The format's icon and name, inline. */
export function CourtFormat({
  format,
  className,
  testId,
}: {
  format: GameFormat
  className?: string
  testId?: string
}) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5', className)}
      data-testid={testId}
      data-format={format}
    >
      <FormatIcon format={format} />
      <FormattedMessage id={`format.${format}`} />
    </span>
  )
}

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
