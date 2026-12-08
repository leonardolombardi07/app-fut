import { type Position, type SlotRole } from '@repo/domain'
import { type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { AbbreviationChip } from '@/components/ui/abbreviation-chip'

/**
 * Every position abbreviation in the app ("MC", "ZAG"), explaining itself.
 * Inside anything pressable pass `within="control"`; see `AbbreviationChip`.
 */
export function PositionAbbreviation({
  position,
  ...props
}: { position: Position | undefined } & Omit<
  ComponentProps<typeof AbbreviationChip>,
  'short' | 'name'
>) {
  const intl = useIntl()
  return (
    <AbbreviationChip
      short={intl.formatMessage({ id: `position.short.${position ?? 'none'}` })}
      name={intl.formatMessage({ id: `position.${position ?? 'none'}` })}
      {...props}
    />
  )
}

/** A formation place's role ("ZA", "MO"), explaining itself the same way. */
export function RoleAbbreviation({
  role,
  ...props
}: { role: SlotRole } & Omit<ComponentProps<typeof AbbreviationChip>, 'short' | 'name'>) {
  const intl = useIntl()
  return (
    <AbbreviationChip
      short={intl.formatMessage({ id: `slot.${role}` })}
      name={intl.formatMessage({ id: `slot.name.${role}` })}
      {...props}
    />
  )
}
