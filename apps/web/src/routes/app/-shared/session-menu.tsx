import { standingEntriesFor, type Session } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { Suspense, useState } from 'react'
import { useIntl } from 'react-intl'
import { deleteSession, useAttendances, useDayLedger, useViewer } from '@/lib/data'
import { bookingsShown } from '@/lib/unfinished'
import { ConfirmDelete, DeleteItem, MoreMenu } from './confirm-delete'

/** On its card in the list; the pelada's own screen has it in its settings. */
export function SessionMenu({
  session,
  label,
  leave = false,
  className,
}: {
  session: Session
  /** Names the pelada, where several cards sit side by side. */
  label?: string
  /** On the pelada's own screen: go back to the list once it is gone. */
  leave?: boolean
  className?: string
}) {
  const intl = useIntl()
  /* The question reads the pelada's answers and money: only once someone asks it. */
  const [asking, setAsking] = useState<boolean>()
  return (
    <>
      <MoreMenu
        testId={`session-more-${session.id}`}
        {...(label === undefined ? {} : { label })}
        {...(className === undefined ? {} : { className })}
      >
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.session.action' })}
          testId={`session-delete-${session.id}`}
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      {asking === undefined ? null : (
        <DeleteSession session={session} open={asking} onOpenChange={setAsking} leave={leave} />
      )}
    </>
  )
}

type DeleteSessionProps = {
  session: Session
  open: boolean
  onOpenChange: (open: boolean) => void
  leave: boolean
}

/**
 * Asks before deleting a pelada. The day's money is read as the question
 * opens, under its own boundary: while it arrives the screen stays as it is.
 */
export function DeleteSession(props: DeleteSessionProps) {
  return (
    <Suspense fallback={null}>
      <DeleteSessionQuestion {...props} />
    </Suspense>
  )
}

function DeleteSessionQuestion({ session, open, onOpenChange, leave }: DeleteSessionProps) {
  const intl = useIntl()
  const navigate = useNavigate()
  const viewer = useViewer()
  const attendances = useAttendances(session.id)
  const ledger = useDayLedger(session.groupId, session.id, viewer.playerId)
  const money = standingEntriesFor(ledger, { sessionId: session.id }).length > 0
  /* Those who answered a pelada still to come are told. */
  const told =
    session.status === 'scheduled' && attendances.some((row) => row.playerId !== viewer.playerId)

  return (
    <ConfirmDelete
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'delete.session.title' })}
      description={intl.formatMessage(
        { id: 'delete.session.description' },
        { told: String(told), bookings: String(bookingsShown) },
      )}
      blocked={money ? intl.formatMessage({ id: 'delete.session.money' }) : undefined}
      confirm={intl.formatMessage({ id: 'delete.session.action' })}
      testId="session-delete-dialog"
      onConfirm={async () => {
        const deleted = await deleteSession({ sessionId: session.id })
        if (deleted && leave) {
          void navigate({ to: '/app/grupo/$groupId/peladas', params: { groupId: session.groupId } })
        }
        return deleted
      }}
    />
  )
}
