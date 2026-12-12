import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CircleDollarSign } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { useMyGroups } from '../my-groups'

/**
 * Base register: no volt, no playful type. Shows only to the person who owes,
 * and only while they do.
 */
export function DebtBadge({ groupId, playerId }: { groupId: GroupId; playerId: PlayerId }) {
  const format = useFormat()
  const viewer = useViewer()
  /* The shell's own answer, as the navigation and the home's banner read it, so all three agree. */
  const owed = useMyGroups().find((mine) => mine.group.id === groupId)?.myBalance ?? 0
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
