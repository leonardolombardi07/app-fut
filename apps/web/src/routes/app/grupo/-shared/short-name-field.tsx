import { GroupShortName } from '@repo/domain'
import { useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'

/**
 * The group's short name, reported on leaving the field: the Sobre saves it
 * then, the create-group flow holds it. `null` is back to the name itself; a
 * name that is not one goes back to the last good value.
 */
export function ShortNameField({
  value,
  onCommit,
  disabled = false,
}: {
  value: string | undefined
  onCommit: (next: string | null) => void
  disabled?: boolean
}) {
  const intl = useIntl()

  return (
    <TextField
      key={`short-${value ?? ''}`}
      label={intl.formatMessage({ id: 'settings.identity.shortName' })}
      help={intl.formatMessage({ id: 'settings.identity.shortName.hint' })}
      defaultValue={value ?? ''}
      maxLength={10}
      disabled={disabled}
      data-testid="group-short-name"
      onBlur={(event) => {
        /* Emptied: back to the name itself. */
        if (event.target.value.trim() === '') {
          if (value !== undefined) onCommit(null)
          return
        }
        const named = GroupShortName.safeParse(event.target.value)
        if (!named.success) {
          event.target.value = value ?? ''
          return
        }
        if (named.data !== value) onCommit(named.data)
      }}
    />
  )
}
