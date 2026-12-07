import { freePaletteEntry, paletteColour, type BoardTeam } from '@repo/domain'
import { Palette } from 'lucide-react'
import { type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { Popover } from '@/components/ui/popover'
import { Tooltip } from '@/components/ui/tooltip'
import { TeamColoursField } from '../colours-editor'
import { painted, type Edit } from './team-actions'
import { useTeamName } from '@/lib/team-label'

/**
 * A team's colours, primary first. Live: a preset applies at once, a picked
 * colour once the hand rests, so one drag across the shades is one command.
 */
export function TeamColourEditor({
  team,
  teams,
  onEdit,
  cue = false,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: (edit: Edit) => void
  /** Says it can be painted: a brush beside the badge, and a tooltip. */
  cue?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const label = intl.formatMessage({ id: 'board.team.colour' }, { team: teamName(team) })
  return (
    <Popover
      title={label}
      align="end"
      trigger={
        cue ? (
          <CueTrigger team={team} label={label} />
        ) : (
          <button
            type="button"
            aria-label={label}
            data-testid={`team-colours-${team.id}`}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
          >
            <TeamBadge
              colours={team.colours}
              name={teamName(team)}
              size="sm"
              className="size-7 rounded-full"
            />
          </button>
        )
      }
    >
      <ColourChoices team={team} teams={teams} onEdit={onEdit} />
    </Popover>
  )
}

/** The badge with a brush beside it, in a pill; it takes the popover's trigger props. */
function CueTrigger({
  team,
  label,
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & { team: BoardTeam; label: string }) {
  const teamName = useTeamName()
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid={`team-colours-${team.id}`}
        className="flex h-7 items-center gap-0.5 rounded-full border border-border bg-surface pr-1.5 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        {...props}
      >
        <TeamBadge
          colours={team.colours}
          name={teamName(team)}
          size="sm"
          className="-my-px -ml-px size-7 rounded-full"
        />
        <Palette aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}

/** The colours to pick from, live: for a popover or a sheet. */
export function ColourChoices({
  team,
  teams,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: (edit: Edit) => void
}) {
  const others = teams.filter((row) => row.id !== team.id)
  return (
    <TeamColoursField
      colours={team.colours}
      base={paletteColour(freePaletteEntry(others))}
      testId="team-colours"
      onChange={(colours) => {
        const edit = painted(teams, team, colours)
        if (edit) onEdit(edit)
      }}
    />
  )
}
