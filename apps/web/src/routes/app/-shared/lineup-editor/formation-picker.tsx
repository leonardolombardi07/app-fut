import {
  changeFormation,
  defaultFormation,
  formationText,
  formationsFor,
  formationsOf,
  reshapeLineup,
  type BoardTeam,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { Popover } from '@/components/ui/popover'
import { Stepper } from '@/components/ui/stepper'
import { space } from '@/lib/punctuation'
import { useFormationOptions } from './team-shape'

/**
 * A team's formation from the bar over its pitch: its size and the formation
 * in use, and nothing more, as several pitches side by side would make a
 * fuller editor heavy. Kept formations stay as they are (the team page edits
 * those); each change applies at once.
 */
export function FormationPicker<Team extends BoardTeam>({
  team,
  onChange,
}: {
  team: Team
  onChange: (team: Team) => void
}) {
  const intl = useIntl()
  const size = team.lineup.slots.length
  const options = useFormationOptions(size)
  const current = formationText(team.lineup.formation)
  /* Another kept formation is switched to on the team page, not picked twice here. */
  const taken = new Set(
    formationsOf(team).list.map((shape) => formationText(shape.formation)),
  )
  const title = intl.formatMessage(
    { id: 'board.team.formationOf' },
    { team: team.name, formation: current },
  )
  return (
    <Popover
      title={title}
      trigger={
        <button
          type="button"
          data-testid={`team-formation-pick-${team.id}`}
          className="-my-1 inline-flex min-h-11 shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-on-pitch"
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-position py-0.5 pr-1.5 pl-2.5 text-xs font-bold text-on-position">
            <span className="sr-only">
              <FormattedMessage id="team.formation" />
              {space}
            </span>
            {current}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </span>
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        <Stepper
          label={intl.formatMessage({ id: 'team.size' })}
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={size}
          testId="team-size"
          onValueChange={(next) => {
            /* Another size plays none of the kept formations. */
            const resized: Team = {
              ...team,
              lineup: reshapeLineup(team.lineup, defaultFormation(next)),
            }
            delete resized.formations
            onChange(resized)
          }}
        />
        <Combobox
          label={intl.formatMessage({ id: 'team.formation' })}
          value={current}
          data-testid="team-formation"
          options={options.filter((option) => option.value === current || !taken.has(option.value))}
          onValueChange={(text) => {
            const next = formationsFor(size).find((formation) => formationText(formation) === text)
            if (next && text !== current) onChange(changeFormation(team, next))
          }}
        />
      </div>
    </Popover>
  )
}
