import { type MatchId } from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { discardMatch } from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../../-shared/confirm-delete'

/** Discarding a match where it is listed. It asks first, as the match page does. */
export function MatchMenu({ matchId, number }: { matchId: MatchId; number: number }) {
  const intl = useIntl()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <MoreMenu
        label={intl.formatMessage({ id: 'matches.more' }, { number })}
        testId={`match-more-${String(number)}`}
      >
        <DeleteItem
          label={intl.formatMessage({ id: 'match.discard' })}
          testId={`match-more-discard-${String(number)}`}
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.match.title' })}
        description={intl.formatMessage({ id: 'delete.match.description' })}
        confirm={intl.formatMessage({ id: 'match.discard' })}
        testId={`match-more-dialog-${String(number)}`}
        onConfirm={() => discardMatch({ matchId })}
      />
    </>
  )
}
