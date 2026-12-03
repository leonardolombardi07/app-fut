import { mayAmend, type LedgerAccess, type PlayerId } from '@repo/domain'
import { Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { reverseEntry } from '@/lib/data'
import { ConfirmDelete, MoreMenu } from '../confirm-delete'
import { type FeedItem } from './model'

/**
 * A caixa row's "more" menu: reversing an expense or a payment where it is
 * listed, for whoever may amend it. Money is never deleted and never in the
 * change history, so it asks first and the reversal stays in the record.
 */
export function EntryMenu({
  item,
  title,
  access,
  viewer,
}: {
  item: FeedItem
  /** How the row names it, to tell this menu from the others'. */
  title: string
  access: LedgerAccess
  viewer: PlayerId
}) {
  const intl = useIntl()
  const [asking, setAsking] = useState(false)
  if (item.kind !== 'expense' && item.kind !== 'payment') return null
  if (!mayAmend(access, viewer, item.entry)) return null
  const targetId = item.entry.id
  return (
    <>
      <MoreMenu
        label={intl.formatMessage({ id: 'ledger.row.more' }, { title })}
        testId={`ledger-more-${item.key}`}
        /* Narrow from md up, where the caixa's middle column is tight and the title needs the room. */
        className="size-11 shrink-0 md:size-8"
      >
        <MenuItem
          tone="danger"
          icon={<Undo2 />}
          testId={`ledger-more-reverse-${item.key}`}
          onSelect={() => {
            setAsking(true)
          }}
        >
          {intl.formatMessage({ id: 'ledger.entry.reverse' })}
        </MenuItem>
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'ledger.entry.reverseTitle' }, { title })}
        description={intl.formatMessage({ id: 'ledger.entry.reverseHint' })}
        confirm={intl.formatMessage({ id: 'ledger.entry.reverseConfirm' })}
        testId={`ledger-more-dialog-${item.key}`}
        onConfirm={() => reverseEntry({ targetId })}
      />
    </>
  )
}
