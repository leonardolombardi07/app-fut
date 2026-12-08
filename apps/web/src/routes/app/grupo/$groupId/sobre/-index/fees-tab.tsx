import { type Group } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { setGroupFees } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../../../../-shared/screen'
import { FeeField, feeLabel, fees } from '../../../-shared/fee-field'

/** What the group charges. Fields for who keeps the caixa, the prices for everyone else. */
export function FeesTab({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const format = useFormat()

  return (
    <div className="max-w-2xl">
      <Section title={intl.formatMessage({ id: 'group.overview.fees' })}>
        <Card className="flex flex-col gap-3" data-testid="overview-fees">
          {editable ? (
            <div className="grid grid-cols-1 gap-3 @xl/screen:grid-cols-2">
              {fees.map((fee) => (
                /* Saved on leaving the field, like the group's name. */
                <FeeField
                  key={fee}
                  fee={fee}
                  value={group[fee]}
                  help={intl.formatMessage({ id: 'group.overview.fees.hint' })}
                  onCommit={(value) => {
                    void setGroupFees(
                      fee === 'monthlyFee'
                        ? { groupId: group.id, monthlyFee: value }
                        : { groupId: group.id, dropInFee: value },
                    )
                  }}
                />
              ))}
            </div>
          ) : (
            fees.map((fee) => (
              <p key={fee} className="flex justify-between gap-3">
                <FormattedMessage id={feeLabel[fee]} />
                <span className="font-semibold tabular-nums">{format.money(group[fee])}</span>
              </p>
            ))
          )}
        </Card>
      </Section>
    </div>
  )
}
