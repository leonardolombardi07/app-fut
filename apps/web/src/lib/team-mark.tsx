import { type MediaFileId, type TeamId } from '@repo/domain'
import { type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'

type Look = { colours?: readonly string[] | undefined; avatar?: MediaFileId | undefined }

type Props = {
  size?: ComponentProps<typeof TeamBadge>['size']
  /**
   * Its picture opens enlarged, as a player's photo does. Off only where
   * pressing the badge already does something (inside a link, a button, a
   * draggable card, an editor's "change image"): a button of its own would be
   * invalid nesting and would steal that press.
   */
  zoomable?: boolean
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

/** The one way a team is drawn small. Decorative unless it zooms: its name is always next to it. */
export function TeamMark({ team, name, size, zoomable = true, className }: Props) {
  const intl = useIntl()
  const teamName = useTeamName()
  if (team === undefined) return null
  const shownName = name ?? ('id' in team ? teamName(team) : '')
  return (
    <TeamBadge
      colours={team.colours}
      picture={teamPicture(team)}
      name={shownName}
      zoom={
        zoomable
          ? {
              open: intl.formatMessage({ id: 'picture.zoom.open' }, { name: shownName }),
              title: intl.formatMessage({ id: 'picture.zoom.title' }, { name: shownName }),
              close: intl.formatMessage({ id: 'common.close' }),
            }
          : undefined
      }
      {...(size === undefined ? {} : { size })}
      {...(className === undefined ? {} : { className })}
    />
  )
}
