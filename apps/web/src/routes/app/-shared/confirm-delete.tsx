import { Ellipsis, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'

/**
 * The question before deleting something: a small centred dialog (a sheet
 * with no body), its consequences in the description and the answers in the
 * footer. `blocked` says why it cannot be done now; the answer is then only
 * to keep it. The confirm button waits for the server: a deletion is never
 * optimistic.
 */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  description,
  confirm,
  blocked,
  onConfirm,
  testId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** What goes with it, what stays, and whether it can be undone. */
  description: string
  /** The confirm button's text, the action itself ("Excluir pelada"). */
  confirm: string
  /** Why it cannot be deleted now, instead of the description. */
  blocked?: string | undefined
  /** Resolves to whether it was deleted; the dialog closes either way. */
  onConfirm: () => Promise<boolean>
  testId: string
}) {
  const intl = useIntl()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={blocked ?? description}
      testId={testId}
      footer={
        <div className="flex flex-col gap-2">
          {blocked === undefined ? (
            <Button
              variant="danger"
              fullWidth
              disabled={busy}
              data-testid={`${testId}-confirm`}
              onClick={() => {
                setBusy(true)
                void onConfirm().then(() => {
                  setBusy(false)
                  onOpenChange(false)
                })
              }}
            >
              {confirm}
            </Button>
          ) : null}
          <Button
            variant={blocked === undefined ? 'ghost' : 'secondary'}
            fullWidth
            data-testid={`${testId}-keep`}
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id={blocked === undefined ? 'delete.keep' : 'common.close'} />
          </Button>
        </div>
      }
    />
  )
}

/**
 * The "more" button of a screen's header, or of a card or row, for what is
 * done rarely, such as deleting the thing it is about.
 */
export function MoreMenu({
  children,
  testId,
  label,
  className,
}: {
  children: ReactNode
  testId: string
  /** Names the thing, where several sit side by side (a list of cards). */
  label?: string
  className?: string
}) {
  const intl = useIntl()
  return (
    <Menu
      trigger={
        <IconButton
          label={label ?? intl.formatMessage({ id: 'delete.more' })}
          data-testid={testId}
          {...(className === undefined ? {} : { className })}
        >
          <Ellipsis aria-hidden="true" />
        </IconButton>
      }
    >
      {children}
    </Menu>
  )
}

/** The menu item that opens the question. */
export function DeleteItem({
  label,
  onSelect,
  testId,
}: {
  label: string
  onSelect: () => void
  testId: string
}) {
  return (
    <MenuItem tone="danger" icon={<Trash2 />} onSelect={onSelect} testId={testId}>
      {label}
    </MenuItem>
  )
}
