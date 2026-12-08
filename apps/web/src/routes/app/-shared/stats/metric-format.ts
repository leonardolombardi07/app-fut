import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { type Metric } from './metrics'

/** Writes a metric's value; `null` is a dash. */
export function useMetricFormat(): (
  metric: Pick<Metric, 'format'>,
  value: number | null,
) => string {
  const intl = useIntl()
  const format = useFormat()
  return useMemo(
    () => (metric, value) => {
      if (value === null) return unknownValue
      switch (metric.format) {
        case 'count':
          return intl.formatNumber(value)
        case 'rate':
          return intl.formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        case 'percent':
          return format.percent(value)
        case 'signed':
          return intl.formatNumber(value, { signDisplay: 'exceptZero' })
        case 'signedRate':
          return intl.formatNumber(value, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            signDisplay: 'exceptZero',
          })
        case 'duration':
          return format.duration(value)
      }
    },
    [intl, format],
  )
}
