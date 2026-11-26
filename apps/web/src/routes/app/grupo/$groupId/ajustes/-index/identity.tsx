import { GroupName, type Group } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { setGroupIdentity } from '@/lib/data'
import { HeaderColourPicker, IconPicker } from '../../../-shared/look-pickers'

type Identity = Omit<Parameters<typeof setGroupIdentity>[0], 'groupId'>

/**
 * How the group shows itself: name, icon and the colour of its header. Live,
 * like the other settings, and the screen's own header is the preview.
 */
export function Identity({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()

  /* One field at a time: a rename and an icon tapped together are two changes. */
  function change(next: Identity): void {
    void setGroupIdentity({ groupId: group.id, ...next })
  }

  return (
    <Card className="flex flex-col gap-5" data-testid="group-identity">
      <TextField
        key={group.name}
        label={intl.formatMessage({ id: 'settings.identity.name' })}
        defaultValue={group.name}
        maxLength={40}
        disabled={!editable}
        data-testid="group-name"
        /* Saved on leaving the field: a name half typed is not a change. */
        onBlur={(event) => {
          const named = GroupName.safeParse(event.target.value)
          if (!named.success) {
            event.target.value = group.name
            return
          }
          if (named.data !== group.name) change({ name: named.data })
        }}
      />
      <IconPicker
        name={group.name}
        value={group.icon ?? null}
        disabled={!editable}
        onChange={(icon) => {
          change({ icon })
        }}
      />
      <HeaderColourPicker
        value={group.colour ?? null}
        disabled={!editable}
        onChange={(colour) => {
          change({ colour })
        }}
      />
    </Card>
  )
}
