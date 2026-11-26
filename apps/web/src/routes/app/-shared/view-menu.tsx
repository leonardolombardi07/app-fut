import { type MessageKey } from '@repo/i18n'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { colon } from '@/lib/punctuation'

export type ViewOption<View extends string> = { value: View; label: MessageKey; icon: LucideIcon }

/**
 * How an area is looked at, as Trello switches a board's view: one control at
 * the start of a toolbar that names the current view and opens the others.
 */
export function ViewMenu<View extends string>({
  value,
  onValueChange,
  options,
  about,
  testId,
}: {
  value: View
  onValueChange: (view: View) => void
  options: readonly ViewOption<View>[]
  /** What the choice is about, e.g. "Ver times como". */
  about: MessageKey
  testId: string
}) {
  const intl = useIntl()
  const current = options.find((option) => option.value === value) ?? options[0]
  if (!current) return null
  return (
    <ComboboxMenu
      label={intl.formatMessage({ id: about })}
      testId={testId}
      value={value}
      options={options.map((option) => ({
        value: option.value,
        label: intl.formatMessage({ id: option.label }),
        icon: <option.icon className="size-4" />,
      }))}
      onValueChange={onValueChange}
      trigger={
        <button type="button" className={chipClass(true)} data-testid={testId}>
          <current.icon aria-hidden="true" className="size-4" />
          <span className="sr-only">
            {intl.formatMessage({ id: about })}
            {colon}
          </span>
          <FormattedMessage id={current.label} />
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      }
    />
  )
}
