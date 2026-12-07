import { formationText, type TeamSheet } from '@repo/domain'
import { type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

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
  menu?: ReactNode
  /** In place of the team's badge. */
  badge?: ReactNode
  /** In place of the formation. */
  formation?: ReactNode
  /** In place of the team's name. */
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
      {badge ?? <TeamMark team={team} name={teamName(team)} size="sm" className="rounded-full" />}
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
