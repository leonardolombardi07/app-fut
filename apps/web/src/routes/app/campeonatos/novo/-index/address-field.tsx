import { type SlugProblem } from '@repo/domain'
import { useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { absoluteUrl } from '@/lib/share'
import { problemText, typedSlug } from '../../../-shared/address-setting'

/**
 * Where the page of a championship of no group opens: it is published from
 * the start (C27.2), so its address is asked for with the name it comes
 * from, and the field says so where it can be read before creating.
 */
export function AddressField({
  value,
  problem,
  checking,
  showError,
  onChange,
}: {
  /** As it will be sent: typed, or made from the name. */
  value: string
  problem: SlugProblem | undefined
  checking: boolean
  showError: boolean
  onChange: (typed: string) => void
}) {
  const intl = useIntl()
  const empty = value === ''
  const error =
    problem !== undefined
      ? intl.formatMessage({ id: problemText(problem) })
      : showError && empty
        ? intl.formatMessage({ id: 'championship.new.address.required' })
        : undefined
  return (
    <div className="flex max-w-xl flex-col gap-1">
      <TextField
        label={intl.formatMessage({ id: 'championship.new.address' })}
        help={intl.formatMessage({ id: 'championship.new.address.help' })}
        value={value}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        inputMode="url"
        maxLength={40}
        data-testid="championship-address"
        {...(error === undefined
          ? {
              hint: intl.formatMessage(
                {
                  id: checking
                    ? 'championship.new.address.checking'
                    : 'championship.new.address.link',
                },
                {
                  link: absoluteUrl(
                    `/c/${empty ? intl.formatMessage({ id: 'address.field.placeholder' }) : value}`,
                  ),
                },
              ),
            }
          : { error })}
        onChange={(event) => {
          onChange(typedSlug(event.target.value))
        }}
      />
      <p className="text-sm text-text-muted" data-testid="championship-address-public">
        {intl.formatMessage({ id: 'championship.new.address.public' })}
      </p>
    </div>
  )
}
