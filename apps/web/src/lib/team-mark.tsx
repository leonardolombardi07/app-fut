import { type MediaFileId, type TeamId } from '@repo/domain'
import { type ComponentProps } from 'react'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'

/** What a team looks like: its shirts and its own picture, whatever kind of team it is. */
type Look = { colours?: readonly string[] | undefined; avatar?: MediaFileId | undefined }

type Props = {
  size?: ComponentProps<typeof TeamBadge>['size']
  className?: string
} & (
  | {
      /** Absent: a team not known (a slot not decided yet), and nothing is drawn. */
      team:
        (Look & { id: TeamId; name?: string | undefined; ordinal?: number | undefined }) | undefined
      /** Default: what the team is called in the place around. */
      name?: undefined
    }
  | {
      team: Look | undefined
      /** What the line beside it calls the team, when the place has its own words for it. */
      name: string
    }
)

/**
 * A team's mark, the one way a team is drawn small (C16.4): its own picture
 * when it has one, else its shirt with its initials. Decorative: its name is
 * always next to it.
 */
export function TeamMark({ team, name, size, className }: Props) {
  const teamName = useTeamName()
  if (team === undefined) return null
  return (
    <TeamBadge
      colours={team.colours}
      picture={teamPicture(team)}
      name={name ?? ('id' in team ? teamName(team) : '')}
      {...(size === undefined ? {} : { size })}
      {...(className === undefined ? {} : { className })}
    />
  )
}
