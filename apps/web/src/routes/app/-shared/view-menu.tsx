import { type MessageKey } from '@repo/i18n'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { colon } from '@/lib/punctuation'

export type ViewOption<View extends string> = { value: View; label: MessageKey; icon: LucideIcon }

/** As Trello switches a board's view: one control that names the current view and opens the others. */
export function ViewMenu<View extends string>({
  value,
  onValueChange,
  options,
  about,
  testId,
  collapse = false,
}: {
  value: View
  onValueChange: (view: View) => void
  options: readonly ViewOption<View>[]
  about: MessageKey
  testId: string
  /** Only the view's icon on a phone; the name stays for screen readers. */
  collapse?: boolean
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
        <button
          type="button"
          className={cn(
            chipClass(true),
            collapse && 'max-md:min-w-11 max-md:justify-center max-md:px-0',
          )}
          data-testid={testId}
        >
          <current.icon aria-hidden="true" className="size-4" />
          <span className="sr-only">
            {intl.formatMessage({ id: about })}
            {colon}
          </span>
          <span className={cn(collapse && 'max-md:sr-only')}>
            <FormattedMessage id={current.label} />
          </span>
          <ChevronDown aria-hidden="true" className={cn('size-4', collapse && 'max-md:hidden')} />
        </button>
      }
    />
  )
}
