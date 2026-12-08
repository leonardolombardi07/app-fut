import { Meter as BaseMeter } from '@base-ui/react/meter'
import { cn } from '@/lib/cn'

type MeterProps = {
  /** For assistive technology. */
  label: string
  value: number
  max: number
  /** Shown above the bar. */
  valueText: string
  tone?: 'default' | 'onStage'
}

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
