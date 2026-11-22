import { type GroupId } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { addPlayers } from '@/lib/data'

/** Add one person by name. They enter as a guest with no account and claim the profile later. */
export function AddPersonSheet({
  groupId,
  open,
  onOpenChange,
}: {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const [name, setName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  const [saving, setSaving] = useState(false)
  const valid = name.trim().length >= 2

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'roster.add.title' })}
      description={intl.formatMessage({ id: 'roster.add.description' })}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          setSaving(true)
          void addPlayers({
            groupId,
            players: [{ name, ...(goalkeeper ? { position: 'goalkeeper' as const } : {}) }],
          }).then((added) => {
            setSaving(false)
            if (!added) return
            setName('')
            setGoalkeeper(false)
            setShowError(false)
            onOpenChange(false)
          })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'session.addGuest.name' })}
          placeholder={intl.formatMessage({ id: 'session.addGuest.namePlaceholder' })}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          data-testid="person-name"
          {...(showError && !valid
            ? { error: intl.formatMessage({ id: 'session.addGuest.error' }) }
            : {})}
        />
        <Switch
          label={intl.formatMessage({ id: 'session.addGuest.goalkeeper' })}
          checked={goalkeeper}
          onCheckedChange={setGoalkeeper}
        />
        <Button type="submit" fullWidth pending={saving} data-testid="person-submit">
          <FormattedMessage id="roster.add.submit" />
        </Button>
      </form>
    </Sheet>
  )
}
