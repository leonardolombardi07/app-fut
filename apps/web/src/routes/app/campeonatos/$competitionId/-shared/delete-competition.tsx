import { standingEntriesFor, type Competition, type GroupId } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { deleteCompetition, useLedger } from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../-shared/confirm-delete'

/** The championship's "more" menu, with deleting it. For its organizers. */
export function DeleteCompetition({
  competition,
  groupId,
}: {
  competition: Competition
  /** Only a group's championship has organizers who may delete it. */
  groupId: GroupId
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  const ledger = useLedger(groupId)
  const money = standingEntriesFor(ledger, { competitionId: competition.id }).length > 0
  const blocked =
    competition.series !== undefined
      ? intl.formatMessage({ id: 'delete.competition.series' })
      : money
        ? intl.formatMessage({ id: 'delete.competition.money' })
        : undefined

  return (
    <>
      <MoreMenu testId="competition-more">
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.competition.action' })}
          testId="competition-delete"
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.competition.title' }, { name: competition.name })}
        description={intl.formatMessage({ id: 'delete.competition.description' })}
        blocked={blocked}
        confirm={intl.formatMessage({ id: 'delete.competition.action' })}
        testId="competition-delete-dialog"
        onConfirm={async () => {
          const deleted = await deleteCompetition({ competitionId: competition.id })
          if (deleted) {
            void navigate({ to: '/app/grupo/$groupId/campeonatos', params: { groupId } })
          }
          return deleted
        }}
      />
    </>
  )
}
