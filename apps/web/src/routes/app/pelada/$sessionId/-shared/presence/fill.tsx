import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/** How full the day's places are: no cap, still far, getting there, full. */
export type FillTone = 'open' | 'low' | 'near' | 'full'

/** From half the places the count turns amber, and green once every place is taken. */
const nearShare = 0.5

export function fillTone(confirmed: number, capacity: number | undefined): FillTone {
  if (capacity === undefined) return 'open'
  if (confirmed >= capacity) return 'full'
  return confirmed / capacity >= nearShare ? 'near' : 'low'
}

/** Quiet colours: a count, not an alert. */
export const fillText: Record<FillTone, string> = {
  open: 'text-text-muted',
  low: 'text-text-muted',
  near: 'text-warning',
  full: 'text-positive',
}

/**
 * "Confirmados · 24", or "Confirmados · 24/30" with a cap, coloured by how
 * full the day is. One text for eyes and ears alike: a second sentence
 * beside it ("20 de 20 confirmados") only repeated it (C7.2.5). Inline, so
 * it can be a heading's text.
 */
export function FillCount({
  confirmed,
  capacity,
  className,
}: {
  confirmed: number
  capacity: number | undefined
  className?: string
}) {
  const intl = useIntl()
  const tone = fillTone(confirmed, capacity)
  return (
    <span
      className={cn('text-sm font-semibold tabular-nums', fillText[tone], className)}
      data-testid="participants-count"
      data-tone={tone}
    >
      {capacity === undefined
        ? intl.formatMessage({ id: 'participants.count.open' }, { confirmed })
        : intl.formatMessage({ id: 'participants.count' }, { confirmed, capacity })}
    </span>
  )
}
