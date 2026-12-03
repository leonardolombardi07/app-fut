import { type Invite } from '@repo/domain'
import { Link2Off } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { revokeInvite } from '@/lib/data'
import { ConfirmDelete } from '../../../../-shared/confirm-delete'

/** Ends an open invite link, after asking: it cannot be undone. */
export function RevokeInvite({ invite }: { invite: Invite }) {
  const intl = useIntl()
  const [asking, setAsking] = useState(false)
  const action = intl.formatMessage({ id: 'delete.invite.action' })
  return (
    <>
      <IconButton
        label={action}
        data-testid="invite-revoke"
        onClick={() => {
          setAsking(true)
        }}
      >
        <Link2Off aria-hidden="true" />
      </IconButton>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.invite.title' })}
        description={intl.formatMessage({ id: 'delete.invite.description' })}
        confirm={action}
        testId="invite-revoke-dialog"
        onConfirm={() => revokeInvite({ inviteId: invite.id })}
      />
    </>
  )
}
