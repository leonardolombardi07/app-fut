import { type CompetitionTeam } from '@repo/domain'
import { type ComponentProps } from 'react'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'

/**
 * A championship team's badge, beside a line that names it: its picture or
 * its shirt with its initials. Nothing for a team no longer known (a slot not
 * decided yet), so the name beside it stands alone.
 */
export function TeamMark({
  team,
  size = 'sm',
  className,
}: {
  team: CompetitionTeam | undefined
  size?: ComponentProps<typeof TeamBadge>['size']
  className?: string
}) {
  const teamName = useTeamName()
  if (team === undefined) return null
  return (
    <TeamBadge
      colours={team.colours}
      picture={teamPicture(team)}
      name={teamName(team)}
      size={size}
      {...(className === undefined ? {} : { className })}
    />
  )
}
