import { FormattedMessage } from 'react-intl'
import { useFormat } from '@/lib/format'

/**
 * What is still missing somewhere, in the status colours: amber while money
 * is owed, green once it is all paid. Always in words too, never colour alone.
 */
export function Pending({ amount }: { amount: number }) {
  const format = useFormat()
  return amount > 0 ? (
    <span className="font-semibold text-warning" data-testid="pending-open">
      <FormattedMessage id="ledger.pending.open" values={{ amount: format.money(amount) }} />
    </span>
  ) : (
    <span className="font-semibold text-positive" data-testid="pending-settled">
      <FormattedMessage id="ledger.pending.settled" />
    </span>
  )
}
