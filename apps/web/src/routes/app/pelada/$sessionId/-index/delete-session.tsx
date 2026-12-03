import { standingEntriesFor, type Session } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { deleteSession, useAttendances, useLedger, useViewer } from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../-shared/confirm-delete'

/** The pelada's "more" menu, for whoever manages it: deleting it. Sharing rides on the title. */
export function SessionMenu({ session }: { session: Session }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const viewer = useViewer()
  const attendances = useAttendances(session.id)
  const ledger = useLedger(session.groupId)
  const money = standingEntriesFor(ledger, { sessionId: session.id }).length > 0
  /* Those who answered a pelada still to come are told: then it is not undone. */
  const told =
    session.status === 'scheduled' && attendances.some((row) => row.playerId !== viewer.playerId)

  return (
    <>
      <MoreMenu testId="session-more">
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.session.action' })}
          testId="session-delete"
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.session.title' })}
        description={intl.formatMessage(
          { id: 'delete.session.description' },
          { told: String(told) },
        )}
        blocked={money ? intl.formatMessage({ id: 'delete.session.money' }) : undefined}
        confirm={intl.formatMessage({ id: 'delete.session.action' })}
        testId="session-delete-dialog"
        onConfirm={async () => {
          const deleted = await deleteSession({ sessionId: session.id })
          if (deleted) {
            void navigate({
              to: '/app/grupo/$groupId/peladas',
              params: { groupId: session.groupId },
            })
          }
          return deleted
        }}
      />
    </>
  )
}
