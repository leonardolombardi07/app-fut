import { Meter as BaseMeter } from '@base-ui/react/meter'
import { cn } from '@/lib/cn'

type MeterProps = {
  /** Names what is being measured, for assistive technology. */
  label: string
  value: number
  max: number
  /** The value in words, e.g. "14 de 16 confirmados". Shown above the bar. */
  valueText: string
  tone?: 'default' | 'onStage'
}

/** A known quantity within a range, such as places filled. */
export function Meter({ label, value, max, valueText, tone = 'default' }: MeterProps) {
  return (
    <BaseMeter.Root
      value={Math.min(value, max)}
      max={max}
      aria-label={label}
      aria-valuetext={valueText}
      className="flex flex-col gap-2"
    >
      <span className="text-sm font-semibold">{valueText}</span>
      <BaseMeter.Track
        className={cn(
          'h-2 overflow-hidden rounded-full',
          tone === 'default' ? 'bg-border' : 'bg-stage-line',
        )}
      >
        <BaseMeter.Indicator
          className={cn(
            'h-full rounded-full transition-all',
            tone === 'default' ? 'bg-action' : 'bg-volt',
          )}
        />
      </BaseMeter.Track>
    </BaseMeter.Root>
  )
}
