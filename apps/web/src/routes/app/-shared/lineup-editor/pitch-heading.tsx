import { formationText, type TeamSheet } from '@repo/domain'
import { type ReactNode } from 'react'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { useTeamName } from '@/lib/team-label'

/** The bar over a pitch: whose it is and how they line up. */
export function PitchHeading({
  team,
  className,
  children,
  menu,
  badge,
  formation,
  name,
}: {
  team: TeamSheet
  className?: string
  children?: ReactNode
  /** What the team can do, last in the bar. */
  menu?: ReactNode
  /** In place of the team's badge, such as its colours to edit. */
  badge?: ReactNode
  /** In place of the formation, such as a control to change it. */
  formation?: ReactNode
  /** In place of the team's name, such as a link to its page. */
  name?: ReactNode
}) {
  const teamName = useTeamName()
  return (
    <div
      className={cn(
        'flex min-h-12 items-center gap-2 bg-pitch-stripe px-3 text-on-pitch',
        className,
      )}
    >
      {badge ?? (
        <TeamBadge
          colours={team.colours}
          picture={teamPicture(team)}
          name={teamName(team)}
          size="sm"
          className="rounded-full"
        />
      )}
      <h3 className="min-w-0 flex-1 truncate font-semibold">{name ?? teamName(team)}</h3>
      {children}
      {formation ?? (
        <span className="rounded-full bg-position px-2.5 py-0.5 text-xs font-bold text-on-position">
          {formationText(team.lineup.formation)}
        </span>
      )}
      {menu}
    </div>
  )
}
