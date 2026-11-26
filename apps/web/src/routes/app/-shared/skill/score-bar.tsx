import { Meter } from '@base-ui/react/meter'
import type { SkillScore } from '@repo/domain'

/**
 * A 0 to 100 score as a thin bar under its number. It only repeats the number
 * beside it, so it is hidden from assistive technology. An unknown score shows
 * an empty track, never a zero-length fill that reads as a score.
 */
export function ScoreBar({ value }: { value: SkillScore | null }) {
  return (
    <Meter.Root value={value ?? 0} max={100} aria-hidden="true">
      <Meter.Track className="h-1 overflow-hidden rounded-full bg-border">
        {value === null ? null : <Meter.Indicator className="h-full rounded-full bg-action" />}
      </Meter.Track>
    </Meter.Root>
  )
}
