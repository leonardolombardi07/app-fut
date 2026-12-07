import { type Centavos, type LedgerAccess, type PlayerId, type Transfer } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { type NameOf } from './parties'
import { type PaymentTarget } from './payment-sheet'

/**
 * A player's own position and the payments that settle it. A member records
 * only what they paid another player; paying the pot is the organizers' to mark.
 */
export function Mine({
  viewer,
  position,
  plan,
  access,
  nameOf,
  onPaid,
}: {
  viewer: PlayerId
  position: Centavos | undefined
  plan: readonly Transfer[]
  access: LedgerAccess
  nameOf: NameOf
  onPaid: (target: PaymentTarget) => void
}) {
  const format = useFormat()
  const amount = position ?? 0
  const pays = plan.filter((transfer) => transfer.from === viewer)
  const receives = plan.filter((transfer) => transfer.to === viewer)

  return (
    <Card className="flex flex-col gap-3" data-testid="my-ledger">
      <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="ledger.mine.title" />
      </p>
      <p
        className={cn(
          'text-2xl font-semibold',
          amount > 0 ? 'text-warning' : amount < 0 ? 'text-positive' : 'text-text',
        )}
      >
        {amount > 0 ? (
          <FormattedMessage id="ledger.mine.owes" values={{ amount: format.money(amount) }} />
        ) : amount < 0 ? (
          <FormattedMessage
            id="ledger.mine.getsBack"
            values={{ amount: format.money(Math.abs(amount)) }}
          />
        ) : (
          <FormattedMessage id="ledger.mine.settled" />
        )}
      </p>
      {pays.length + receives.length === 0 ? null : (
        <ul className="flex flex-col divide-y divide-border">
          {[...pays, ...receives].map((transfer) => (
            <li
              key={`${transfer.from}-${transfer.to}`}
              className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2"
            >
              <span className="text-sm">
                <FormattedMessage
                  id="ledger.transfer"
                  values={{
                    from: nameOf(transfer.from),
                    to: nameOf(transfer.to),
                    amount: format.money(transfer.amount),
                  }}
                />
              </span>
              {transfer.from !== viewer ? null : transfer.to !== 'pot' && access.recordOwn ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid={`paid-${transfer.to}`}
                  onClick={() => {
                    onPaid(transfer)
                  }}
                >
                  <FormattedMessage id="ledger.mine.paid" />
                </Button>
              ) : (
                <span className="text-xs text-text-muted">
                  <FormattedMessage id="ledger.mine.askOrganizer" />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
