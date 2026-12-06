import { type ReactNode } from 'react'
import { Chip } from '@/components/ui/chip'

/**
 * The criterion in force for one question of the next match, and the others
 * one tap away. A tap changes it for this match only; the day's own is in the
 * pelada's settings.
 */
export function CriterionChips<Rule extends string>({
  label,
  value,
  options,
  onValueChange,
  testId,
}: {
  /** Names the choice, for assistive technology. */
  label: string
  value: Rule
  options: readonly { value: Rule; label: ReactNode }[]
  onValueChange: (rule: Rule) => void
  testId: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="scroll-strip -mx-1 flex gap-1.5 overflow-x-auto px-1 @lg:flex-wrap @lg:overflow-visible"
      data-testid={testId}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          active={option.value === value}
          data-testid={`${testId}-${option.value}`}
          className="shrink-0 px-3"
          onClick={() => {
            onValueChange(option.value)
          }}
        >
          {option.label}
        </Chip>
      ))}
    </div>
  )
}
