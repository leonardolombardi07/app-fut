import { standingEntriesFor, type Competition, type GroupId } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { Suspense, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { deleteCompetition, useCompetitionLedger, useViewer } from '@/lib/data'
import { bookingsShown } from '@/lib/unfinished'
import { ConfirmDelete, DeleteItem, MoreMenu } from './confirm-delete'

export function CompetitionMenu({
  competition,
  groupId,
  label,
  leave = false,
  className,
  onOpenChange,
  children,
}: {
  competition: Competition
  /** Only a group's championship has organizers who may delete it. */
  groupId: GroupId
  /** Names the championship, where several cards sit side by side. */
  label?: string
  /** Go back to the list once it is gone. */
  leave?: boolean
  /** Other items, before deleting. */
  children?: ReactNode
  className?: string
  onOpenChange?: (open: boolean) => void
}) {
  const intl = useIntl()
  /* The question reads the group's money: only once someone asks it. */
  const [asking, setAsking] = useState<boolean>()
  return (
    <>
      <MoreMenu
        testId={`competition-more-${competition.id}`}
        {...(label === undefined ? {} : { label })}
        {...(className === undefined ? {} : { className })}
        {...(onOpenChange === undefined ? {} : { onOpenChange })}
      >
        {children}
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.competition.action' })}
          testId={`competition-delete-${competition.id}`}
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      {asking === undefined ? null : (
        <DeleteCompetition
          competition={competition}
          groupId={groupId}
          open={asking}
          onOpenChange={setAsking}
          leave={leave}
        />
      )}
    </>
  )
}

type DeleteCompetitionProps = {
  competition: Competition
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  leave: boolean
}

/**
 * Asks first; also the settings sheet's way to delete it. The championship's
 * money is read as the question opens, under its own boundary: while it
 * arrives the screen stays as it is.
 */
export function DeleteCompetition(props: DeleteCompetitionProps) {
  return (
    <Suspense fallback={null}>
      <DeleteCompetitionQuestion {...props} />
    </Suspense>
  )
}

function DeleteCompetitionQuestion({
  competition,
  groupId,
  open,
  onOpenChange,
  leave,
}: DeleteCompetitionProps) {
  const intl = useIntl()
  const navigate = useNavigate()
  const viewer = useViewer()
  /* Its own slice of the caixa, as a pelada's question reads its day's; the server refuses the same. */
  const ledger = useCompetitionLedger(groupId, competition.id, viewer.playerId)
  const money = standingEntriesFor(ledger, { competitionId: competition.id }).length > 0
  const blocked =
    competition.series !== undefined
      ? intl.formatMessage({ id: 'delete.competition.series' })
      : money
        ? intl.formatMessage({ id: 'delete.competition.money' })
        : undefined

  return (
    <ConfirmDelete
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'delete.competition.title' }, { name: competition.name })}
      description={intl.formatMessage(
        { id: 'delete.competition.description' },
        { bookings: String(bookingsShown) },
      )}
      blocked={blocked}
      confirm={intl.formatMessage({ id: 'delete.competition.action' })}
      testId="competition-delete-dialog"
      onConfirm={async () => {
        const deleted = await deleteCompetition({ competitionId: competition.id })
        if (deleted && leave) {
          void navigate({ to: '/app/grupo/$groupId/campeonatos', params: { groupId } })
        }
        return deleted
      }}
    />
  )
}
