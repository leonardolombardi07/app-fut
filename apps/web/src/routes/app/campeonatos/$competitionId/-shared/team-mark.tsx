import { type CompetitionTeam } from '@repo/domain'
import { type ComponentProps } from 'react'
import { TeamMark as Mark } from '@/lib/team-mark'

/**
 * A championship team's mark (the app's one `TeamMark`), small by default as
 * a championship's lines are. Nothing for a team no longer known (a slot not
 * decided yet), so the name beside it stands alone.
 */
export function TeamMark({
  team,
  size = 'sm',
  className,
}: {
  team: CompetitionTeam | undefined
  size?: ComponentProps<typeof Mark>['size']
  className?: string
}) {
  return <Mark team={team} size={size} {...(className === undefined ? {} : { className })} />
}
