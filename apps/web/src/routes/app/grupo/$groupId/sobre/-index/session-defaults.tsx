import { type Group } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Stepper } from '@/components/ui/stepper'
import { setGroupDefaults } from '@/lib/data'

/** The team size a new session starts with when its court says nothing. Each session can differ. */
export function SessionDefaults({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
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
          void setGroupDefaults({ groupId: group.id, playersPerTeam })
        }}
      />
      <p className="text-sm text-text-muted">
        <FormattedMessage id="settings.session.hint" />
      </p>
    </Card>
  )
}
