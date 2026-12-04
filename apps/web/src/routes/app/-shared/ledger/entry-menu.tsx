import { mayAmend, type LedgerAccess, type PlayerId } from '@repo/domain'
import { Pencil, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { reverseEntry } from '@/lib/data'
import { ConfirmDelete, MoreMenu } from '../confirm-delete'
import { editableOf, type EditableEntry, type FeedItem } from './model'

/**
 * A caixa row's "more" menu: correcting or reversing an expense or a payment
 * where it is listed, for whoever may amend it. Correcting opens the same
 * sheet that recorded it, filled in. Money is never deleted and never in the
 * change history, so reversing asks first and stays in the record.
 */
export function EntryMenu({
  item,
  title,
  access,
  viewer,
  onEdit,
}: {
  item: FeedItem
  /** How the row names it, to tell this menu from the others'. */
  title: string
  access: LedgerAccess
  viewer: PlayerId
  /** Opens the entry's sheet to correct it. */
  onEdit: (entry: EditableEntry) => void
}) {
  const intl = useIntl()
  const [asking, setAsking] = useState(false)
  if (item.kind !== 'expense' && item.kind !== 'payment') return null
  if (!mayAmend(access, viewer, item.entry)) return null
  const targetId = item.entry.id
  const editable = editableOf(item, access, viewer)
  return (
    <>
      <MoreMenu
        label={intl.formatMessage({ id: 'ledger.row.more' }, { title })}
        testId={`ledger-more-${item.key}`}
        /* Narrow from md up, where the caixa's middle column is tight and the title needs the room. */
        className="size-11 shrink-0 md:size-8"
      >
        {editable === undefined ? null : (
          <MenuItem
            icon={<Pencil />}
            testId={`ledger-more-edit-${item.key}`}
            onSelect={() => {
              onEdit(editable)
            }}
          >
            {intl.formatMessage({ id: 'ledger.entry.edit' })}
          </MenuItem>
        )}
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
