import { LedgerSettings as LedgerSettingsSchema, type Group } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { setLedgerSettings } from '@/lib/data'

/**
 * What members may do and see in the caixa. Live, like the group's other
 * settings: each change is saved as it is made.
 */
export function LedgerSettings({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const settings = group.ledger
  const visibilities = LedgerSettingsSchema.shape.visibility.options

  return (
    <Card className="flex flex-col gap-4" data-testid="ledger-settings">
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold">
          {intl.formatMessage({ id: 'ledger.settings.recording' })}
        </p>
        <fieldset disabled={!editable}>
          <Segmented
            label={intl.formatMessage({ id: 'ledger.settings.recording' })}
            value={settings.recording}
            onValueChange={(recording) => {
              void setLedgerSettings({ groupId: group.id, settings: { ...settings, recording } })
            }}
            options={[
              {
                value: 'organizers',
                label: intl.formatMessage({ id: 'ledger.settings.recording.organizers' }),
              },
              {
                value: 'members',
                label: intl.formatMessage({ id: 'ledger.settings.recording.members' }),
              },
            ]}
          />
        </fieldset>
        <p className="text-sm text-text-muted">
          {intl.formatMessage({ id: 'ledger.settings.recordingHint' })}
        </p>
      </div>
      <Combobox
        label={intl.formatMessage({ id: 'ledger.settings.visibility' })}
        value={settings.visibility}
        disabled={!editable}
        options={visibilities.map((visibility) => ({
          value: visibility,
          label: intl.formatMessage({ id: `ledger.settings.visibility.${visibility}` }),
        }))}
        onValueChange={(visibility) => {
          void setLedgerSettings({ groupId: group.id, settings: { ...settings, visibility } })
        }}
        data-testid="ledger-visibility"
      />
    </Card>
  )
}
