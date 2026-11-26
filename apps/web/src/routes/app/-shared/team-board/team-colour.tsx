import { kitColour } from '@repo/design-tokens'
import { Kit, TeamColour, type BoardTeam } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { KitBadge, kitClass } from '@/components/ui/kit-badge'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { ColoursEditor } from '../colours-editor'
import { painted, recoloured, type Edit } from './team-actions'

/**
 * A team's colours: the bib it wears, which also names it, and the colours
 * picked by hand over it, primary first. Live: a bib applies at once, a picked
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
          data-testid={`team-bib-${team.kit}`}
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        >
          <KitBadge
            kit={team.kit}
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
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="board.team.bib" />
        </legend>
        <div className="flex flex-wrap gap-2">
          {Kit.options.map((kit) => (
            <button
              key={kit}
              type="button"
              aria-pressed={kit === team.kit && team.colours === undefined}
              data-testid={`bib-${kit}`}
              className={cn(
                'size-9 rounded-full border border-border',
                kitClass(kit),
                kit === team.kit && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
              )}
              onClick={() => {
                const edit = recoloured(intl, teams, team, kit)
                if (edit) onEdit(edit)
                else if (team.colours !== undefined) {
                  const plain = painted(teams, team, undefined)
                  if (plain) onEdit(plain)
                }
              }}
            >
              <span className="sr-only">
                <FormattedMessage id={`kit.${kit}`} />
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="board.team.ownColour" />
        </h3>
        <ColoursEditor
          colours={team.colours}
          base={TeamColour.parse(kitColour(team.kit))}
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
            <FormattedMessage id="board.team.bibColour" />
          </Button>
        )}
      </section>
    </div>
  )
}
