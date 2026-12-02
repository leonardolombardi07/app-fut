import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'

/** Someone from outside the group, straight into the day: a first name is enough. */
export function AddGuestSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (guest: { firstName: string; lastName: string; goalkeeper: boolean }) => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  const valid = firstName.trim().length >= 1

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'session.addGuest.title' })}
      description={intl.formatMessage({ id: 'session.addGuest.description' })}
      footer={
        <Button type="submit" form={formId} fullWidth data-testid="guest-submit">
          <FormattedMessage id="session.addGuest.submit" />
        </Button>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          onAdd({ firstName: firstName.trim(), lastName: lastName.trim(), goalkeeper })
          setFirstName('')
          setLastName('')
          setGoalkeeper(false)
          setShowError(false)
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={intl.formatMessage({ id: 'person.firstName' })}
            value={firstName}
            maxLength={40}
            onChange={(event) => {
              setFirstName(event.target.value)
            }}
            autoComplete="off"
            data-testid="guest-name"
            {...(showError && !valid
              ? { error: intl.formatMessage({ id: 'person.firstName.error' }) }
              : {})}
          />
          <TextField
            label={intl.formatMessage({ id: 'person.lastName' })}
            hint={intl.formatMessage({ id: 'person.lastName.hint' })}
            value={lastName}
            maxLength={40}
            onChange={(event) => {
              setLastName(event.target.value)
            }}
            autoComplete="off"
            data-testid="guest-last-name"
          />
        </div>
        <Switch
          label={intl.formatMessage({ id: 'session.addGuest.goalkeeper' })}
          checked={goalkeeper}
          onCheckedChange={setGoalkeeper}
        />
      </form>
    </Sheet>
  )
}
