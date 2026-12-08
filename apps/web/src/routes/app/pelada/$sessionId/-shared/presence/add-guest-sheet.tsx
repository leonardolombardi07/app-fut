import { type GroupId, type PlayerId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { AddToGroupSheet } from '../../../../-shared/participants/add-to-group'

/**
 * Someone new for this pelada: the group's full add flow (find them or create
 * them), and each person added goes on the list through `onAdded`.
 */
export function AddGuestSheet({
  groupId,
  open,
  onOpenChange,
  initialName,
  onAdded,
}: {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  initialName?: string
  onAdded: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  return (
    <AddToGroupSheet
      groupId={groupId}
      open={open}
      onOpenChange={onOpenChange}
      help={intl.formatMessage({ id: 'session.addGuest.description' })}
      onAdded={onAdded}
      {...(initialName === undefined ? {} : { initialName })}
    />
  )
}
