import { freePaletteEntry, paletteColour, type BoardTeam } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TeamBadge } from '@/components/ui/team-badge'
import { Popover } from '@/components/ui/popover'
import { ColoursEditor } from '../colours-editor'
import { painted, type Edit } from './team-actions'

/**
 * A team's colours, primary first. Live: a preset applies at once, a picked
 * colour once the hand rests, so one drag across the shades is one step of undo.
 */
export function TeamColourEditor({
  team,
  teams,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: (edit: Edit) => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'board.team.colour' }, { team: team.name })
  return (
    <Popover
      title={label}
      align="end"
      trigger={
        <button
          type="button"
          aria-label={label}
          data-testid={`team-colours-${team.id}`}
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        >
          <TeamBadge
            colours={team.colours}
            name={team.name}
            size="sm"
            className="size-7 rounded-full"
          />
        </button>
      }
    >
      <ColourChoices team={team} teams={teams} onEdit={onEdit} />
    </Popover>
  )
}

function ColourChoices({
  team,
  teams,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: (edit: Edit) => void
}) {
  const others = teams.filter((row) => row.id !== team.id)
  const base = paletteColour(freePaletteEntry(others))
  return (
    <div className="flex flex-col gap-3">
      <ColoursEditor
        colours={team.colours}
        base={base}
        testId="team-colours"
        onChange={(colours) => {
          const edit = painted(teams, team, colours)
          if (edit) onEdit(edit)
        }}
      />
      {team.colours === undefined ? null : (
        <Button
          variant="ghost"
          size="sm"
          data-testid="colour-clear"
          onClick={() => {
            const edit = painted(teams, team, undefined)
            if (edit) onEdit(edit)
          }}
        >
          <FormattedMessage id="board.team.noColours" />
        </Button>
      )}
    </div>
  )
}
