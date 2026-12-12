import {
  claimedByPlayer,
  type Centavos,
  type GroupId,
  type LedgerAccess,
  type PaymentClaim,
  type PlayerId,
  type Transfer,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { ClaimSheet, unclaimedFees, type ClaimPlace } from './claims'
import { type Fee } from './model'
import { type NameOf } from './parties'
import { type PaymentTarget } from './payment-sheet'

/**
 * Paying another player is the viewer's to record if they may record their
 * own. Paying the pot they say ("Paguei") and an organizer confirms: until
 * then the balance stays as it is and what they said is shown beside it.
 */
export function Mine({
  groupId,
  viewer,
  position,
  plan,
  access,
  nameOf,
  claims,
  fees,
  place,
  onPaid,
}: {
  groupId: GroupId
  viewer: PlayerId
  position: Centavos | undefined
  plan: readonly Transfer[]
  access: LedgerAccess
  nameOf: NameOf
  /** The claims the viewer reads in this view. */
  claims: readonly PaymentClaim[]
  /** The viewer's unpaid fees in this view. */
  fees: readonly Fee[]
  place: ClaimPlace
  onPaid: (target: PaymentTarget) => void
}) {
  const format = useFormat()
  const [claiming, setClaiming] = useState<Transfer>()
  const amount = position ?? 0
  const waiting = claimedByPlayer(claims, viewer)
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
      {waiting === 0 ? null : (
        <p className="text-sm text-text-muted" data-testid="my-ledger-waiting">
          <FormattedMessage id="ledger.mine.waiting" values={{ amount: format.money(waiting) }} />
        </p>
      )}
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
              ) : transfer.to !== 'pot' ? (
                <span className="text-xs text-text-muted">
                  <FormattedMessage id="ledger.mine.askOrganizer" />
                </span>
              ) : waiting >= transfer.amount ? (
                <span className="text-xs text-text-muted" data-testid="claim-waiting">
                  <FormattedMessage id="ledger.mine.waitingShort" />
                </span>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  className="max-md:min-h-11"
                  data-testid="claim-open"
                  onClick={() => {
                    setClaiming(transfer)
                  }}
                >
                  <FormattedMessage id="ledger.mine.claim" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {claiming === undefined ? null : (
        <ClaimSheet
          groupId={groupId}
          suggested={Math.max(0, claiming.amount - waiting)}
          fees={unclaimedFees(fees, claims)}
          place={place}
          onClose={() => {
            setClaiming(undefined)
          }}
        />
      )}
    </Card>
  )
}
