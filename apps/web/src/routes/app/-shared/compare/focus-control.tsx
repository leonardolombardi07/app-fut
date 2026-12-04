import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { type CompareFocus } from './focus'

const order: readonly CompareFocus[] = ['atributos', 'estatisticas', 'ambos']

/** The choice of what is compared, one line on every width. */
export function FocusControl({
  value,
  onChange,
}: {
  value: CompareFocus
  onChange: (focus: CompareFocus) => void
}) {
  const intl = useIntl()
  return (
    <div className="w-full @3xl:w-96" data-testid="compare-focus">
      <Segmented
        label={intl.formatMessage({ id: 'compare.focus' })}
        value={value}
        onValueChange={onChange}
        options={order.map((focus) => ({
          value: focus,
          label: intl.formatMessage({ id: `compare.focus.${focus}` }),
        }))}
      />
    </div>
  )
}
