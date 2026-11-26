import { type SessionId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { categoryLabel, type FeedItem } from './model'
import { type NameOf } from './parties'

/** "novembro" for "2026-11", read in the middle of the month so no time zone moves it. */
export function useMonthName(): (period: string) => string {
  const intl = useIntl()
  return useMemo(
    () => (period: string) => intl.formatDate(`${period}-15T12:00:00Z`, { month: 'long' }),
    [intl],
  )
}

/** The line that names a feed item: the expense's title, "Mensalidade de novembro", "Nando pagou Caixa". */
export function useDescribe(
  nameOf: NameOf,
  sessionDay: (id: SessionId) => string | undefined,
): (item: FeedItem) => string {
  const intl = useIntl()
  const monthName = useMonthName()
  return useMemo(
    () => (item: FeedItem) => {
      switch (item.kind) {
        case 'expense':
          return item.entry.title ?? intl.formatMessage({ id: categoryLabel[item.entry.category] })
        case 'payment':
          return intl.formatMessage(
            { id: 'ledger.payment.title' },
            { from: nameOf(item.entry.from), to: nameOf(item.entry.to) },
          )
        case 'charges': {
          if (item.reason === 'monthly') {
            return item.period === undefined
              ? intl.formatMessage({ id: 'ledger.charge.monthlyUndated' })
              : intl.formatMessage(
                  { id: 'ledger.charge.monthly' },
                  { month: monthName(item.period) },
                )
          }
          if (item.reason === 'dropIn') {
            const day = item.sessionId === undefined ? undefined : sessionDay(item.sessionId)
            return day === undefined
              ? intl.formatMessage({ id: 'ledger.charge.dropInUndated' })
              : intl.formatMessage({ id: 'ledger.charge.dropIn' }, { day })
          }
          return intl.formatMessage({ id: 'ledger.charge.other' })
        }
        case 'payments':
          return intl.formatMessage({ id: 'ledger.payments.title' })
      }
    },
    [intl, monthName, nameOf, sessionDay],
  )
}
