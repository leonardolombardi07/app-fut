import { GroupName, GroupShortName, type Group } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { setGroupIdentity } from '@/lib/data'
import { HeaderColourPicker, IconPicker } from '../../../-shared/look-pickers'
import { AvatarField } from './avatar-field'

type Identity = Omit<Parameters<typeof setGroupIdentity>[0], 'groupId'>

/**
 * How the group shows itself: name, short name, picture, icon and the colour of its header. Live,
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
        required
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
      <TextField
        key={`short-${group.shortName ?? ''}`}
        label={intl.formatMessage({ id: 'settings.identity.shortName' })}
        help={intl.formatMessage({ id: 'settings.identity.shortName.hint' })}
        defaultValue={group.shortName ?? ''}
        maxLength={10}
        disabled={!editable}
        data-testid="group-short-name"
        onBlur={(event) => {
          /* Emptied: back to the name itself. */
          if (event.target.value.trim() === '') {
            if (group.shortName !== undefined) change({ shortName: null })
            return
          }
          const named = GroupShortName.safeParse(event.target.value)
          if (!named.success) {
            event.target.value = group.shortName ?? ''
            return
          }
          if (named.data !== group.shortName) change({ shortName: named.data })
        }}
      />
      {/* Only who may change it sees the picker; anyone else sees the picture in the header. */}
      {editable ? <AvatarField group={group} /> : null}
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
