import { kitColour } from '@repo/design-tokens'
import { Kit, TeamColour, type BoardTeam } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useEffect, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ColourPicker, type ColourPreset } from '@/components/ui/colour-picker'
import { kitClass } from '@/components/ui/kit-badge'
import { Popover } from '@/components/ui/popover'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { colourByName } from '@/lib/colour-names'
import { useSettled } from '../use-settled'
import { painted, recoloured, type Edit } from './team-actions'

/* Shirts people ask for that no bib has. */
const extraColours: readonly { name: string; label: MessageKey }[] = [
  { name: 'vinho', label: 'colour.wine' },
  { name: 'celeste', label: 'colour.sky' },
  { name: 'azul marinho', label: 'colour.navy' },
  { name: 'rosa', label: 'colour.pink' },
  { name: 'verde limao', label: 'colour.lime' },
  { name: 'cinza', label: 'colour.grey' },
  { name: 'dourado', label: 'colour.gold' },
  { name: 'turquesa', label: 'colour.turquoise' },
]

/**
 * A team's colours: the bib it wears, which also names it, and any colour
 * picked by hand over it. Live: a bib applies at once, a picked colour once
 * the hand rests, so one drag across the shades is one step of undo.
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
  /* Painted around the popover, not inside its trigger: the trigger must be the button itself. */
  return (
    <TeamPaint colour={team.colour}>
      <Popover
        title={label}
        align="end"
        trigger={
          <button
            type="button"
            aria-label={label}
            data-testid={`team-bib-${team.kit}`}
            className={cn('size-7 rounded-full border border-border', kitClass(team.kit))}
          />
        }
      >
        <ColourChoices team={team} teams={teams} onEdit={onEdit} />
      </Popover>
    </TeamPaint>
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
  const stored = team.colour ?? kitColour(team.kit)
  const [live, setLive] = useState(stored)
  /* What this picker last sent: an undo or someone else's change is anything else. */
  const sent = useRef(stored)
  useEffect(() => {
    if (stored === sent.current) return
    sent.current = stored
    setLive(stored)
  }, [stored])
  const settle = useSettled((hex: string) => {
    sent.current = hex
    const edit = painted(teams, team, TeamColour.parse(hex))
    if (edit) onEdit(edit)
  })
  const presets: ColourPreset[] = extraColours.flatMap(({ name, label }) => {
    const hex = colourByName(name)
    return hex === undefined ? [] : [{ label: intl.formatMessage({ id: label }), hex }]
  })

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
              aria-pressed={kit === team.kit && team.colour === undefined}
              data-testid={`bib-${kit}`}
              className={cn(
                'size-9 rounded-full border border-border',
                kitClass(kit),
                kit === team.kit && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
              )}
              onClick={() => {
                const edit = recoloured(intl, teams, team, kit)
                if (edit) onEdit(edit)
                else if (team.colour !== undefined) {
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
        <ColourPicker
          value={live}
          onChange={(hex) => {
            setLive(hex)
            settle(hex)
          }}
          presets={presets}
          readName={colourByName}
          labels={{
            area: intl.formatMessage({ id: 'colour.area' }),
            areaValue: (saturation, value) =>
              intl.formatMessage({ id: 'colour.area.value' }, { saturation, value }),
            hue: intl.formatMessage({ id: 'colour.hue' }),
            hex: intl.formatMessage({ id: 'colour.hex' }),
            name: intl.formatMessage({ id: 'colour.name' }),
            unknownName: intl.formatMessage({ id: 'colour.name.unknown' }),
            presets: intl.formatMessage({ id: 'colour.presets' }),
          }}
        />
        {team.colour === undefined ? null : (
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
