import { balances, type Centavos, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CircleDollarSign } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useLedger, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'

/**
 * What one player owes the group, from the ledger's projection: zero when
 * settled or owed money back. Read where the screen has no group insights at
 * hand (the navigation), which would cost far more than the ledger alone.
 */
export function useOwed(groupId: GroupId, playerId: PlayerId): Centavos | 0 {
  const ledger = useLedger(groupId)
  return useMemo(() => {
    const amount = balances(ledger).get(playerId) ?? 0
    return amount > 0 ? amount : 0
  }, [ledger, playerId])
}

/**
 * Money in whole reais, rounded up, for a badge too small for cents: it never
 * shows less than is owed.
 */
export function useShortMoney() {
  const intl = useIntl()
  return function shortMoney(amount: Centavos): string {
    return intl.formatNumber(Math.ceil(amount / 100), {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    })
  }
}

/**
 * The nudge to pay on someone's own profile: filled, so it is seen, and a
 * link straight to where it is paid. Base register: no volt, no playful type.
 * Shows only to the person who owes, and only while they do.
 */
export function DebtBadge({ groupId, playerId }: { groupId: GroupId; playerId: PlayerId }) {
  const format = useFormat()
  const viewer = useViewer()
  const owed = useOwed(groupId, playerId)
  if (playerId !== viewer.playerId || owed === 0) return null
  return (
    <Link
      to="/app/grupo/$groupId/caixa"
      params={{ groupId }}
      data-testid="profile-debt"
      className="inline-flex min-h-6 items-center gap-1 rounded-full bg-danger px-2 text-sm leading-6 font-semibold text-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
    >
      <CircleDollarSign aria-hidden="true" className="size-4" />
      <FormattedMessage id="debt.badge" values={{ amount: format.money(owed) }} />
    </Link>
  )
}
