import { centavos, parseCentavos, type Centavos, type Group } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { setGroupFees } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../../../../-shared/screen'

type Fee = 'monthlyFee' | 'dropInFee'

const fees: readonly Fee[] = ['monthlyFee', 'dropInFee']

const feeLabel = {
  monthlyFee: 'settings.fees.monthly',
  dropInFee: 'settings.fees.dropIn',
} as const satisfies Record<Fee, MessageKey>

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
                <FeeField key={fee} group={group} fee={fee} />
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

/** One price, typed in reais and saved on leaving the field, like the group's name. */
function FeeField({ group, fee }: { group: Group; fee: Fee }) {
  const intl = useIntl()
  const format = useFormat()
  const current = group[fee]
  const shown = format.money(current)

  function save(value: Centavos): void {
    void setGroupFees(
      fee === 'monthlyFee'
        ? { groupId: group.id, monthlyFee: value }
        : { groupId: group.id, dropInFee: value },
    )
  }

  return (
    <TextField
      /* A change from elsewhere shows at once. */
      key={current}
      label={intl.formatMessage({ id: feeLabel[fee] })}
      help={intl.formatMessage({ id: 'group.overview.fees.hint' })}
      inputMode="decimal"
      defaultValue={shown}
      data-testid={`group-${fee}`}
      onBlur={(event) => {
        const typed = event.target.value
        /* Emptied: free. */
        const value = typed.trim() === '' ? centavos(0) : parseCentavos(typed)
        if (value === undefined || value < 0) {
          event.target.value = shown
          return
        }
        if (value !== current) save(value)
        else event.target.value = shown
      }}
    />
  )
}
