import { sides, type Side } from '@repo/domain'
import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { NumberInput } from '@/components/ui/number-input'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'

/** One team's half of the score, in the words of whoever asks for it. */
export type SideScore = {
  name: string
  colours?: readonly string[] | undefined
  picture?: string | undefined
  value: number
  /** As low as the minus goes, e.g. the goals that already have a scorer. */
  min: number
  max: number
  /** Name of the minus button, e.g. "One goal fewer for Azul". */
  decreaseLabel: string
  increaseLabel: string
  testId?: string
}

/**
 * The score of a match being typed in: both teams side by side at every
 * width, each with its badge, its name and its goals one tap at a time. Used
 * wherever a result is entered after the fact, so it knows no message of its
 * own: every label comes from the caller.
 *
 * With `shown`, a narrow container has room for one team's details only: the
 * names then become a switch that says which team's are below. From a wide
 * container both are shown and the names are plain text again.
 */
export function ScoreSides({
  label,
  home,
  away,
  onChange,
  shown,
}: {
  /** Names the pair of counters for assistive technology. */
  label: string
  home: SideScore
  away: SideScore
  onChange: (side: Side, value: number) => void
  /** `label` is read before the team's name, e.g. "Show the players of". */
  shown?: { label: string; value: Side; onChange: (side: Side) => void } | undefined
}) {
  const radios = useId()
  const score = { home, away }
  return (
    <fieldset className="@container min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="grid grid-cols-2 gap-x-3 @xl:gap-x-6">
        {sides.map((side) => {
          const team = score[side]
          const badge = (
            <TeamBadge colours={team.colours} picture={team.picture} name={team.name} size="sm" />
          )
          return (
            <div
              key={side}
              className="flex min-w-0 flex-col items-center gap-1.5 @xl:flex-row @xl:justify-between @xl:gap-3"
            >
              {shown === undefined ? null : (
                <label
                  className={cn(
                    'flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold @xl:hidden',
                    'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
                    shown.value === side
                      ? 'border-action bg-action text-on-action'
                      : 'border-border text-text',
                  )}
                >
                  <input
                    type="radio"
                    name={radios}
                    checked={shown.value === side}
                    className="sr-only"
                    onChange={() => {
                      shown.onChange(side)
                    }}
                  />
                  {badge}
                  <span className="sr-only">{shown.label}</span>
                  <span className="min-w-0 truncate">{team.name}</span>
                </label>
              )}
              <span
                className={cn(
                  'max-w-full min-w-0 items-center gap-2 font-semibold',
                  shown === undefined ? 'flex' : 'hidden @xl:flex',
                )}
              >
                {badge}
                <span className="min-w-0 truncate">{team.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <IconButton
                  label={team.decreaseLabel}
                  disabled={team.value <= team.min}
                  className="border border-border"
                  data-testid={team.testId === undefined ? undefined : `${team.testId}-less`}
                  onClick={() => {
                    onChange(side, Math.max(team.min, team.value - 1))
                  }}
                >
                  <Minus aria-hidden="true" />
                </IconButton>
                <NumberInput
                  label={team.name}
                  value={team.value}
                  min={team.min}
                  max={team.max}
                  onValueChange={(next) => {
                    onChange(side, next)
                  }}
                  className="w-20 font-display text-5xl leading-none"
                  {...(team.testId === undefined ? {} : { testId: team.testId })}
                />
                <IconButton
                  label={team.increaseLabel}
                  disabled={team.value >= team.max}
                  className="border border-border"
                  data-testid={team.testId === undefined ? undefined : `${team.testId}-more`}
                  onClick={() => {
                    onChange(side, Math.min(team.max, team.value + 1))
                  }}
                >
                  <Plus aria-hidden="true" />
                </IconButton>
              </span>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
