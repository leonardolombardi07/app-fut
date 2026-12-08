import { centavos, parseCentavos, type Centavos } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { useFormat } from '@/lib/format'

/*
 * One of the group's prices, for the Sobre's "Valores" (saved as it is left)
 * and for the create-group flow (held until the group is created).
 */

export type Fee = 'monthlyFee' | 'dropInFee'

export const fees: readonly Fee[] = ['monthlyFee', 'dropInFee']

export const feeLabel = {
  monthlyFee: 'settings.fees.monthly',
  dropInFee: 'settings.fees.dropIn',
} as const satisfies Record<Fee, MessageKey>

/**
 * Typed in reais and reported on leaving the field, like the group's name. A
 * price that does not read as one goes back to the last good value, so the
 * owner never holds an invalid price.
 */
export function FeeField({
  fee,
  value,
  onCommit,
  help,
  disabled = false,
}: {
  fee: Fee
  value: Centavos
  onCommit: (value: Centavos) => void
  help: string
  disabled?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const shown = format.money(value)

  return (
    <TextField
      /* A change from elsewhere shows at once. */
      key={value}
      label={intl.formatMessage({ id: feeLabel[fee] })}
      help={help}
      inputMode="decimal"
      defaultValue={shown}
      disabled={disabled}
      data-testid={`group-${fee}`}
      onBlur={(event) => {
        const typed = event.target.value
        /* Emptied: free. */
        const next = typed.trim() === '' ? centavos(0) : parseCentavos(typed)
        if (next === undefined || next < 0) {
          event.target.value = shown
          return
        }
        if (next !== value) onCommit(next)
        else event.target.value = shown
      }}
    />
  )
}
