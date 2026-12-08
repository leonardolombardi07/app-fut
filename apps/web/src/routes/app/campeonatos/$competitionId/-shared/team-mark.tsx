import { type CompetitionTeam } from '@repo/domain'
import { type ComponentProps } from 'react'
import { TeamMark as Mark } from '@/lib/team-mark'

/** Nothing for a team not known (a slot not decided yet), so the name beside it stands alone. */
export function TeamMark({
  team,
  size = 'sm',
  zoomable = true,
  className,
}: {
  team: CompetitionTeam | undefined
  size?: ComponentProps<typeof Mark>['size']
  /** Off inside a link, a button or a card that is one tap target (see `Mark`). */
  zoomable?: boolean
  className?: string
}) {
  return (
    <Mark
      team={team}
      size={size}
      zoomable={zoomable}
      {...(className === undefined ? {} : { className })}
    />
  )
}
