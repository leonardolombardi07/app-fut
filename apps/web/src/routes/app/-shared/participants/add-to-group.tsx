import { type GroupId, type PlayerId } from '@repo/domain'
import { UserPlus } from 'lucide-react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'

/* The group's own add flow: find someone who already uses the app, or create them with everything. */
const addPerson = lazySheet(() =>
  import('../add-person-sheet').then((module) => module.AddPersonSheet),
)

/** The participants lists' add action: it says it adds to the group, with the app's add-person icon. */
export function AddToGroupButton({
  testId,
  className,
  onClick,
}: {
  testId: string
  className?: string
  onClick: () => void
}) {
  const intl = useIntl()
  return (
    <IconButton
      label={intl.formatMessage({ id: 'participants.addToGroup' })}
      data-testid={testId}
      {...(className === undefined ? {} : { className })}
      {...addPerson.intent}
      onClick={onClick}
    >
      <UserPlus aria-hidden="true" className="size-5" />
    </IconButton>
  )
}

/**
 * The same sheet as the group's Jogadores, with what adding means here behind
 * its "?". `onAdded` runs for each person added, "add and continue" and a
 * look-alike picked instead included, so the list can take them in.
 */
export function AddToGroupSheet({
  groupId,
  open,
  onOpenChange,
  initialName,
  help,
  onAdded,
}: {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What was typed in the list's search, as the name to start from. */
  initialName?: string
  help: string
  onAdded: (playerId: PlayerId) => void
}) {
  return (
    <addPerson.Sheet
      groupId={groupId}
      open={open}
      onOpenChange={onOpenChange}
      help={help}
      onEach={onAdded}
      {...(initialName === undefined || initialName === '' ? {} : { initialName })}
    />
  )
}
