import { type GameFormat } from '@repo/domain'
import { Fence, Trees, Warehouse, type LucideIcon } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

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
