import { rotationRulesOf, type Group } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { setGroupRotation } from '@/lib/data'
import { RotationRulesFields } from '../../../../-shared/rotation-rules-fields'
import { Section } from '../../../../-shared/screen'
import { GroupDefaultMark } from '../../../-shared/group-default-mark'

/** How the next match is prepared: every pelada follows it until it sets rules of its own. */
export function RotationTab({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()

  return (
    <div className="max-w-4xl">
      <Section
        title={intl.formatMessage({ id: 'rotation.title' })}
        help={intl.formatMessage({ id: 'rotation.about.text' })}
        mark={<GroupDefaultMark />}
      >
        <Card data-testid="overview-rotation">
          {/* All five rules for everyone; only who manages peladas changes them. */}
          <RotationRulesFields
            testId="group-rotation"
            value={rotationRulesOf(undefined, group)}
            disabled={!editable}
            onChange={(next) => {
              void setGroupRotation({ groupId: group.id, rotation: next })
            }}
          />
        </Card>
      </Section>
    </div>
  )
}
