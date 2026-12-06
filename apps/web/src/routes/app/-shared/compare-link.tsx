import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { CompareIcon } from './compare-icon'

/** Opens the comparison with this player already chosen. Only for the group's own people. */
export function CompareLink({ groupId, playerId }: { groupId: GroupId; playerId: PlayerId }) {
  return (
    <Link
      to="/app/grupo/$groupId/comparar"
      params={{ groupId }}
      search={{ a: playerId }}
      data-testid="profile-compare"
      className={buttonClass({ variant: 'secondary', size: 'sm' })}
    >
      <CompareIcon className="size-5" />
      {/* On a phone the words would push the screen's title out of its header: the icon stays. */}
      <span className="max-sm:sr-only">
        <FormattedMessage id="compare.action" />
      </span>
    </Link>
  )
}
