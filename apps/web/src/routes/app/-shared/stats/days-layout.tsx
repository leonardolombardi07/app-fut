import { type ReactNode } from 'react'
import { Chip } from '@/components/ui/chip'

/** Too many for one segmented control, so chips. */
export function MeasureChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 @xl:mx-0 @xl:flex-wrap @xl:overflow-visible @xl:px-0 @xl:pb-0"
      data-testid="stats-day-measure"
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          active={option.value === value}
          onClick={() => {
            onChange(option.value)
          }}
          data-testid={`stats-measure-${option.value}`}
        >
          {option.label}
        </Chip>
      ))}
    </div>
  )
}

export function DaysLayout({ calendar, chart }: { calendar: ReactNode; chart: ReactNode }) {
  if (chart === null) return calendar
  return (
    <div className="flex flex-col gap-6 @5xl:flex-row @5xl:items-end">
      <div className="min-w-0 @5xl:max-w-1/2 @5xl:shrink-0">{calendar}</div>
      {chart}
    </div>
  )
}
