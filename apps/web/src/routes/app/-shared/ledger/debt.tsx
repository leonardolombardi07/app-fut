import { balances, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CircleDollarSign } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage } from 'react-intl'
import { useLedger, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'

/**
 * The nudge to pay on someone's own profile: filled, so it is seen, and a
 * link straight to where it is paid. Base register: no volt, no playful type.
 * Shows only to the person who owes, and only while they do.
 */
export function DebtBadge({ groupId, playerId }: { groupId: GroupId; playerId: PlayerId }) {
  const format = useFormat()
  const viewer = useViewer()
  const ledger = useLedger(groupId)
  /* Read from the ledger, as the navigation does; kept apart from it so the shell loads none of the profile. */
  const owed = useMemo(() => balances(ledger).get(playerId) ?? 0, [ledger, playerId])
  if (playerId !== viewer.playerId || owed <= 0) return null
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
