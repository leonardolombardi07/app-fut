import { type MatchId } from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { discardMatch } from '@/lib/data'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../../-shared/confirm-delete'

/**
 * A match card's "more" menu, beside its "+": discarding the match where it is
 * listed, without opening it. It asks first, as the match page does, and the
 * change history brings it back.
 */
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
