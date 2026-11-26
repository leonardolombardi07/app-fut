import { AttributeGroup } from '@repo/domain'
import { ChevronDown, Eye } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip, chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { isAttributeLens, type FactLens, type Lens } from './lens'

/** What to see on the players: one chip each, and the attribute groups behind one more. */
export function LensMenu({
  value,
  onValueChange,
  options,
  attributes,
  variant = 'chips',
}: {
  value: Lens
  onValueChange: (lens: Lens) => void
  options: readonly FactLens[]
  /** Offer the attribute groups: the group's own, never for outsiders. */
  attributes: boolean
  /** `menu` is one control that says what is shown, for a toolbar. */
  variant?: 'chips' | 'menu'
}) {
  const intl = useIntl()
  const group = isAttributeLens(value) ? value : undefined
  if (variant === 'menu') {
    return (
      <ComboboxMenu<Lens>
        label={intl.formatMessage({ id: 'lens.label' })}
        testId="lens"
        value={value}
        options={[
          ...options.map((lens) => ({
            value: lens,
            label: intl.formatMessage({ id: `lens.${lens}` }),
            group: intl.formatMessage({ id: 'lens.label' }),
          })),
          ...(attributes
            ? AttributeGroup.options.map((option) => ({
                value: option,
                label: intl.formatMessage({ id: `attribute.group.${option}` }),
                group: intl.formatMessage({ id: 'lens.attributes' }),
              }))
            : []),
        ]}
        onValueChange={onValueChange}
        trigger={
          <button type="button" className={chipClass(false)} data-testid="lens-menu">
            <Eye aria-hidden="true" className="size-4" />
            <FormattedMessage
              id="lens.show"
              values={{
                lens: intl.formatMessage({
                  id: isAttributeLens(value)
                    ? (`attribute.group.${value}` as const)
                    : (`lens.${value}` as const),
                }),
              }}
            />
            <ChevronDown aria-hidden="true" className="size-4" />
          </button>
        }
      />
    )
  }
  return (
    <div
      role="group"
      aria-label={intl.formatMessage({ id: 'lens.label' })}
      data-testid="lens-menu"
      className="flex flex-wrap gap-1.5"
    >
      {options.map((lens) => (
        <Chip
          key={lens}
          active={lens === value}
          data-testid={`lens-${lens}`}
          onClick={() => {
            onValueChange(lens)
          }}
        >
          <FormattedMessage id={`lens.${lens}`} />
        </Chip>
      ))}
      {attributes ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'lens.attributes' })}
          testId="lens"
          value={group}
          options={AttributeGroup.options.map((option) => ({
            value: option,
            label: intl.formatMessage({ id: `attribute.group.${option}` }),
          }))}
          onValueChange={onValueChange}
          trigger={
            <button
              type="button"
              className={chipClass(group !== undefined)}
              data-testid="lens-attributes"
            >
              {group === undefined ? (
                <FormattedMessage id="lens.attributes" />
              ) : (
                <FormattedMessage id={`attribute.group.${group}`} />
              )}
              <ChevronDown aria-hidden="true" className="size-4" />
            </button>
          }
        />
      ) : null}
    </div>
  )
}
