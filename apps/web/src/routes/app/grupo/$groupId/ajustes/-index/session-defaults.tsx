import { type Group } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'
import { setGroupDefaults, useVenues } from '@/lib/data'

/** What a new session of the group starts with. Each session can differ. */
export function SessionDefaults({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const venues = useVenues()
  return (
    <Card className="flex flex-col gap-3" data-testid="session-defaults">
      <Stepper
        label={intl.formatMessage({ id: 'rules.size' })}
        decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
        increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
        min={2}
        max={11}
        disabled={!editable}
        value={group.playersPerTeam}
        testId="group-size"
        onValueChange={(playersPerTeam) => {
          void setGroupDefaults({ groupId: group.id, playersPerTeam, venueId: group.venueId })
        }}
      />
      <Combobox
        label={intl.formatMessage({ id: 'settings.session.venue' })}
        value={group.venueId}
        disabled={!editable}
        data-testid="group-venue"
        options={venues.map((venue) => ({ value: venue.id, label: venue.name }))}
        onValueChange={(venueId) => {
          void setGroupDefaults({
            groupId: group.id,
            playersPerTeam: group.playersPerTeam,
            venueId,
          })
        }}
      />
      <p className="text-sm text-text-muted">
        <FormattedMessage id="settings.session.hint" />
      </p>
    </Card>
  )
}
