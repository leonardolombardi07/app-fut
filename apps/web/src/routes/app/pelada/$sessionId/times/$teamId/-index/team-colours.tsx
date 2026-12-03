import { freePaletteEntry, paletteColour, type BoardTeam } from '@repo/domain'
import { Plus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { ColoursEditor } from '../../../../../-shared/colours-editor'
import { TeamColourEditor } from '../../../../../-shared/team-board/team-colour'
import { painted, type Edit } from '../../../../../-shared/team-board/team-actions'

/**
 * A team's shirts with a "+" right beside them, so an organizer sees at once
 * that more can be added or these changed. Both open the same choices.
 */
export function TeamColours({
  team,
  teams,
  onEdit,
  tone = 'default',
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: (edit: Edit) => void
  /** Over the grass, the "+" takes the pitch's colours. */
  tone?: 'default' | 'onPitch'
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'teamPage.colours.add' }, { team: team.name })
  return (
    <span className="inline-flex shrink-0 items-center">
      <TeamColourEditor team={team} teams={teams} onEdit={onEdit} />
      <Popover
        title={intl.formatMessage({ id: 'board.team.colour' }, { team: team.name })}
        align="start"
        trigger={
          <IconButton
            label={label}
            data-testid={`team-colours-add-${team.id}`}
            className={cn('size-9', tone === 'onPitch' && 'text-on-pitch hover:bg-pitch')}
          >
            <Plus aria-hidden="true" className="size-5" />
          </IconButton>
        }
      >
        <ColourChoices team={team} teams={teams} onEdit={onEdit} />
      </Popover>
    </span>
  )
}

/* As on the board's own colour editor: kept apart so the two can move on their own. */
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
