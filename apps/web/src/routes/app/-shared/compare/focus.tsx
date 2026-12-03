import { useIntl } from 'react-intl'
import { z } from 'zod'
import { Segmented } from '@/components/ui/segmented'

/**
 * What the mano a mano holds up: the attributes as they stand today, the
 * numbers of the period, or both. Its values are the address's words.
 */
export const CompareFocus = z.enum(['ambos', 'atributos', 'estatisticas'])
export type CompareFocus = z.infer<typeof CompareFocus>

/** Both, so the address stays clean when nothing was chosen. */
export const defaultFocus: CompareFocus = 'ambos'

/** For a search param: the default is left out. */
export function focusParam(focus: CompareFocus): CompareFocus | undefined {
  return focus === defaultFocus ? undefined : focus
}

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
