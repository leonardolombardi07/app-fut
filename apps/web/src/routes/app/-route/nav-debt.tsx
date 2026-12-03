import { type GroupId, type PlayerId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { useOwed, useShortMoney } from '../-shared/ledger/debt'

/**
 * The Caixa item's nudge while the viewer owes: assertive (filled, with the
 * amount wherever it fits) but in the base register. On the phone's bar, the
 * amount in whole reais on the icon's corner; on a closed rail, which has no
 * room for it, a dot there, the amount being in the tooltip and the name; on
 * an open rail, the exact amount at the end of the row. Screen readers hear
 * "Você deve" before the amount, inside the link's own name.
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
