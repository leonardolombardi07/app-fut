import { markedBillings, type Billing } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'

/** How someone pays in a group: the same choice when adding them and when editing them. */
export function BillingField({
  value,
  onValueChange,
  testId,
}: {
  value: Billing
  onValueChange: (billing: Billing) => void
  testId?: string
}) {
  const intl = useIntl()
  return (
    <div data-testid={testId}>
      <Segmented<Billing>
        label={intl.formatMessage({ id: 'member.edit.billing' })}
        showLabel
        required
        help={intl.formatMessage({ id: 'member.edit.billingHelp' })}
        value={value}
        onValueChange={onValueChange}
        options={markedBillings.map((billing) => ({
          value: billing,
          label: intl.formatMessage({ id: `member.billing.${billing}` }),
        }))}
      />
    </div>
  )
}
