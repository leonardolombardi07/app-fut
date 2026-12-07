import { displayName, type GroupId, type Player } from '@repo/domain'
import { UserMinus } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { removeMember, useStanding, useViewer } from '@/lib/data'
import { ConfirmDelete, MoreMenu } from '../confirm-delete'

/**
 * The "more" button beside a player's name, in the panel and on the profile:
 * the rare things an organizer does about the member, such as taking them out
 * of the group. It asks first; their games and money stay, and they can be
 * brought back in. Not shown to anyone who could not do any of it, nor for
 * oneself.
 */
export function MemberMenu({
  groupId,
  player,
  onRemoved,
}: {
  groupId: GroupId
  player: Player
  /** After they are out: close the panel, or leave the profile. */
  onRemoved: () => void
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, player.id)
  const [confirming, setConfirming] = useState(false)
  if (!membership || viewer.playerId === player.id || !can('roster.edit')) return null
  const name = displayName(player)
  return (
    <>
      <MoreMenu testId="member-more">
        <MenuItem
          tone="danger"
          icon={<UserMinus />}
          testId="member-more-remove"
          onSelect={() => {
            setConfirming(true)
          }}
        >
          {intl.formatMessage({ id: 'member.remove' })}
        </MenuItem>
      </MoreMenu>
      <ConfirmDelete
        open={confirming}
        onOpenChange={setConfirming}
        title={intl.formatMessage({ id: 'member.remove.title' }, { name })}
        description={intl.formatMessage({ id: 'member.remove.description' })}
        confirm={intl.formatMessage({ id: 'member.remove.confirm' })}
        testId="member-more-remove-dialog"
        onConfirm={async () => {
          const removed = await removeMember({ membershipId: membership.id })
          if (removed) onRemoved()
          return removed
        }}
      />
    </>
  )
}
