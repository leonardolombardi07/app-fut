import {
  addFormation,
  changeFormation,
  defaultFormation,
  formationText,
  formationsFor,
  formationsOf,
  maxShapes,
  reshapeLineup,
  switchFormation,
  type BoardTeam,
} from '@repo/domain'
import { ChevronDown, Layers, Plus, Star } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Popover } from '@/components/ui/popover'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { useFormationOptions } from './team-shape'
import { useTeamName } from '@/lib/team-label'

/**
 * A team's formations from the bar over its pitch: its size, the formations
 * it keeps (switch to one, or add one and shape it), and the one in use.
 * Which is the default and removing one stay on the team page, so this stays
 * light with several pitches side by side. Each change applies at once.
 */
export function FormationPicker<Team extends BoardTeam>({
  team,
  onChange,
}: {
  team: Team
  onChange: (team: Team) => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const size = team.lineup.slots.length
  const options = useFormationOptions(size)
  const current = formationText(team.lineup.formation)
  const { list, active, hasDefault } = formationsOf(team)
  /* A kept formation is switched to, not picked a second time. */
  const taken = new Set(list.map((shape) => formationText(shape.formation)))
  const spare = formationsFor(size).find((formation) => !taken.has(formationText(formation)))
  const title = intl.formatMessage(
    { id: 'board.team.formationOf' },
    { team: teamName(team), formation: current },
  )

  function apply(next: Team | undefined): void {
    if (next) onChange(next)
  }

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
            {list.length > 1 ? (
              <span className="inline-flex items-center gap-0.5 opacity-80">
                <Layers aria-hidden="true" className="size-3" />
                <span aria-hidden="true">{list.length}</span>
                <span className="sr-only">
                  {space}
                  <FormattedMessage
                    id="board.team.formationsKept"
                    values={{ count: list.length }}
                  />
                </span>
              </span>
            ) : null}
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
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">
            <FormattedMessage id="team.formations" />
          </span>
          <div
            role="radiogroup"
            aria-label={intl.formatMessage({ id: 'team.formations' })}
            className="flex flex-wrap gap-2"
          >
            {list.map((shape, index) => (
              <button
                /* Two may read the same: people placed differently in the same bands. */
                key={index}
                type="button"
                role="radio"
                aria-checked={index === active}
                data-testid={`team-formation-${team.id}-${index}`}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold',
                  index === active
                    ? 'border-text bg-text text-surface'
                    : 'border-border hover:bg-surface-muted',
                )}
                onClick={() => {
                  apply(switchFormation(team, index))
                }}
              >
                {hasDefault && index === 0 ? (
                  <Star aria-hidden="true" className="size-3.5 fill-current" />
                ) : null}
                {formationText(shape.formation)}
                {hasDefault && index === 0 ? (
                  <span className="text-xs font-normal opacity-80">
                    <FormattedMessage id="team.formations.default" />
                  </span>
                ) : null}
              </button>
            ))}
            {spare !== undefined && list.length < maxShapes ? (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                data-testid={`team-formation-add-${team.id}`}
                onClick={() => {
                  apply(addFormation(team, spare))
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                <FormattedMessage id="team.formations.add" />
              </Button>
            ) : null}
          </div>
        </div>
        <Combobox
          label={intl.formatMessage({ id: 'board.team.formationInUse' })}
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
