import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'

/** The sentence it stands for is its tooltip and what a screen reader hears as it changes. */
export function CountBadge({
  shown,
  total,
  sentence,
  testId,
}: {
  shown: number
  total: number
  /** "12 de 54 pessoas". */
  sentence: string
  testId: string
}) {
  const intl = useIntl()
  return (
    <Tooltip label={sentence}>
      <span
        className="inline-flex h-6 shrink-0 cursor-default items-center rounded-full bg-surface-muted px-2 text-xs font-semibold text-text-muted tabular-nums"
        aria-live="polite"
        data-testid={testId}
      >
        <span aria-hidden="true">
          {intl.formatMessage(
            { id: 'table.count.short' },
            {
              filtered: String(shown !== total),
              shown: intl.formatNumber(shown),
              total: intl.formatNumber(total),
            },
          )}
        </span>
        <span className="sr-only">{sentence}</span>
      </span>
    </Tooltip>
  )
}
