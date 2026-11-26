import { type MessageKey } from '@repo/i18n'
import { Redo2, Undo2, type LucideIcon } from 'lucide-react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { redo, undo, useHistoryState, type ChangeLabel } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useHistoryHere } from './use-history-here'

function Step({
  label,
  what,
  icon: Icon,
  testId,
  className,
  onClick,
}: {
  label: { plain: MessageKey; named: MessageKey }
  what: ChangeLabel | undefined
  icon: LucideIcon
  testId: string
  className: string | undefined
  onClick: () => void
}) {
  const intl = useIntl()
  const name =
    what === undefined
      ? intl.formatMessage({ id: label.plain })
      : intl.formatMessage(
          { id: label.named },
          { what: intl.formatMessage({ id: what.id }, what.values) },
        )
  return (
    <IconButton
      label={name}
      disabled={what === undefined}
      data-testid={testId}
      className={className}
      onClick={onClick}
    >
      <Icon aria-hidden="true" className="size-5" />
    </IconButton>
  )
}

/**
 * Undo and redo for whatever was last changed, wherever it was changed. Each
 * says what it would take back. Absent until there is something, so a screen
 * that only shows things keeps a quiet header.
 */
export function HistoryControls({ className }: { className?: string }) {
  const { undoable, redoable } = useHistoryState()
  const here = useHistoryHere()
  if (!here || (undoable === undefined && redoable === undefined)) return null
  return (
    <div className={cn('flex shrink-0 items-center', className)}>
      <Step
        label={{ plain: 'history.undo', named: 'history.undo.what' }}
        what={undoable}
        icon={Undo2}
        testId="history-undo"
        className="max-md:w-10"
        onClick={undo}
      />
      <Step
        label={{ plain: 'history.redo', named: 'history.redo.what' }}
        what={redoable}
        icon={Redo2}
        testId="history-redo"
        className="max-md:w-10"
        onClick={redo}
      />
    </div>
  )
}
