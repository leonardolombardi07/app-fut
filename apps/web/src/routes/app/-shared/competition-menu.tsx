import { standingEntriesFor, type Competition, type GroupId } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { deleteCompetition, useLedger } from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from './confirm-delete'

/**
 * A championship's "more" menu, with deleting it. For its organizers, on its
 * hub's header and on its card in the group's list.
 */
export function CompetitionMenu({
  competition,
  groupId,
  label,
  leave = false,
  children,
}: {
  competition: Competition
  /** Only a group's championship has organizers who may delete it. */
  groupId: GroupId
  /** Names the championship, where several cards sit side by side. */
  label?: string
  /** On the championship's own screens: go back to the list once it is gone. A card just leaves the list. */
  leave?: boolean
  /** Other items, before deleting: what a narrow hub header folds in here. */
  children?: ReactNode
}) {
  const intl = useIntl()
  /* The question reads the group's money: only once someone asks it. */
  const [asking, setAsking] = useState<boolean>()
  return (
    <>
      <MoreMenu
        testId={`competition-more-${competition.id}`}
        {...(label === undefined ? {} : { label })}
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

function DeleteCompetition({
  competition,
  groupId,
  open,
  onOpenChange,
  leave,
}: {
  competition: Competition
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  leave: boolean
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const ledger = useLedger(groupId)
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
      description={intl.formatMessage({ id: 'delete.competition.description' })}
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
