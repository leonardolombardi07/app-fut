import { balances, type Centavos, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useLedger } from '@/lib/data'
import { useFormat } from '@/lib/format'

/*
 * Self-contained on purpose: the shell is in every page's first script, so
 * this shares no module with the screens (the profile's debt badge reads the
 * same projection on its own).
 */

/** What the viewer owes the group: zero when settled or owed money back. */
function useOwed(groupId: GroupId, playerId: PlayerId): Centavos | 0 {
  const ledger = useLedger(groupId)
  return useMemo(() => {
    const amount = balances(ledger).get(playerId) ?? 0
    return amount > 0 ? amount : 0
  }, [ledger, playerId])
}

/** Whole reais, rounded up, for a badge too small for cents: never less than is owed. */
function useShortMoney() {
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
 * The Caixa item's nudge while the viewer owes: assertive (filled, with the
 * amount wherever it fits) but in the base register. On the phone's bar, the
 * amount in whole reais on the icon's corner; on a closed rail, which has no
 * room for it, a dot there, the amount being in the tooltip and the name; on
 * an open rail, the exact amount at the end of the row. Screen readers hear
 * "Voce deve" before the amount, inside the link's own name.
 */
export function NavDebt({
  groupId,
  viewerId,
  place,
  railOpen,
}: {
  groupId: GroupId
  viewerId: PlayerId
  /** `corner` sits on the icon; `end` closes the row of an open rail. */
  place: 'corner' | 'end'
  railOpen: boolean
}) {
  const format = useFormat()
  const short = useShortMoney()
  const owed = useOwed(groupId, viewerId)
  if (owed === 0) return null
  const pill = 'rounded-full bg-danger font-bold text-surface tabular-nums'
  if (place === 'end') {
    return railOpen ? (
      <span
        data-testid="nav-ledger-debt"
        className={cn(pill, 'ml-auto hidden shrink-0 px-2 text-xs leading-5 md:inline-block')}
      >
        <span className="sr-only">
          <FormattedMessage id="debt.nav.prefix" />
        </span>
        {format.money(owed)}
      </span>
    ) : null
  }
  return (
    <>
      <span
        data-testid="nav-ledger-debt-bar"
        className={cn(
          pill,
          'absolute -top-2 left-3.5 px-1 text-xs leading-4 ring-2 ring-surface md:hidden',
        )}
      >
        <span className="sr-only">
          <FormattedMessage id="debt.nav.prefix" />
        </span>
        {short(owed)}
      </span>
      {railOpen ? null : (
        <span
          data-testid="nav-ledger-debt-dot"
          className="absolute -top-1 -right-1 hidden size-2.5 rounded-full bg-danger ring-2 ring-surface md:block"
        >
          <span className="sr-only">
            <FormattedMessage id="debt.nav.label" values={{ amount: format.money(owed) }} />
          </span>
        </span>
      )}
    </>
  )
}
