import { type Group } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { deleteGroup, useMemberships } from '@/lib/data'
import { bookingsShown } from '@/lib/unfinished'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../../-shared/confirm-delete'

/** The group page's "more" menu, with deleting the group. For its organizers. */
export function DeleteGroup({ group }: { group: Group }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const members = useMemberships(group.id).length

  return (
    <>
      <MoreMenu testId="group-more">
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.group.action' })}
          testId="group-delete"
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.group.title' }, { name: group.name })}
        description={intl.formatMessage(
          { id: 'delete.group.description' },
          { count: members, bookings: String(bookingsShown) },
        )}
        confirm={intl.formatMessage({ id: 'delete.group.action' })}
        testId="group-delete-dialog"
        onConfirm={async () => {
          const deleted = await deleteGroup({ groupId: group.id })
          if (deleted) void navigate({ to: '/app' })
          return deleted
        }}
      />
    </>
  )
}
