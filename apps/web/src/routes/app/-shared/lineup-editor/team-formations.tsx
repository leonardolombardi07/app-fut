import {
  addFormation,
  changeFormation,
  clearDefaultFormation,
  defaultFormation,
  formationText,
  formationsFor,
  formationsOf,
  makeDefaultFormation,
  maxShapes,
  removeFormation,
  reshapeLineup,
  switchFormation,
  type BoardTeam,
} from '@repo/domain'
import { Plus, Star, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { useFormationOptions } from './team-shape'

/**
 * A team's size and its formations. The first may be the default, the one a
 * fresh arrangement lines up in, or there may be none; any one can be in use
 * and any one removed while another is left. Switching keeps everyone in
 * their slot, so slot 3 is the same player in every formation. Each change
 * applies at once, and undo takes it back.
 */
export function TeamFormations<Team extends BoardTeam>({
  team,
  onChange,
}: {
  team: Team
  onChange: (team: Team) => void
}) {
  const intl = useIntl()
  const size = team.lineup.slots.length
  const options = useFormationOptions(size)
  const { list, active, hasDefault } = formationsOf(team)
  const taken = new Set(list.map((shape) => formationText(shape.formation)))
  const spare = formationsFor(size).find((formation) => !taken.has(formationText(formation)))

  function apply(next: Team | undefined): void {
    if (next) onChange(next)
  }

  return (
    <div className="flex flex-col gap-3" data-testid="team-formations">
      <Stepper
        label={intl.formatMessage({ id: 'team.size' })}
        required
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
          {list.map((shape, index) => {
            const text = formationText(shape.formation)
            return (
              <span
                /* Two may read the same: people placed differently in the same bands. */
                key={index}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border',
                  index === active ? 'border-text bg-text text-surface' : 'border-border',
                )}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={index === active}
                  data-testid={`team-formation-${index}`}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3 text-sm font-semibold',
                    list.length > 1 ? 'pr-1' : 'pr-3',
                    index !== active && 'hover:bg-surface-muted',
                  )}
                  onClick={() => {
                    apply(switchFormation(team, index))
                  }}
                >
                  {hasDefault && index === 0 ? (
                    <Star aria-hidden="true" className="size-3.5 fill-current" />
                  ) : null}
                  {text}
                  {hasDefault && index === 0 ? (
                    <span className="text-xs font-normal opacity-80">
                      <FormattedMessage id="team.formations.default" />
                    </span>
                  ) : null}
                </button>
                {list.length > 1 ? (
                  <IconButton
                    label={intl.formatMessage(
                      { id: 'teamPage.formations.removeOne' },
                      { formation: text },
                    )}
                    data-testid={`team-formation-remove-${index}`}
                    className={cn(
                      'size-9',
                      index === active ? 'text-surface hover:bg-transparent' : undefined,
                    )}
                    onClick={() => {
                      apply(removeFormation(team, index))
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                ) : null}
              </span>
            )
          })}
          {spare !== undefined && list.length < maxShapes ? (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11"
              data-testid="team-formation-add"
              onClick={() => {
                apply(addFormation(team, spare))
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="team.formations.add" />
            </Button>
          ) : null}
        </div>
        {hasDefault ? null : (
          <p className="text-xs text-text-muted" data-testid="team-formation-no-default">
            <FormattedMessage id="teamPage.formations.noDefault" />
          </p>
        )}
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Combobox
            label={intl.formatMessage({ id: 'team.formation' })}
            value={formationText(team.lineup.formation)}
            data-testid="team-formation"
            options={options.filter(
              (option) =>
                option.value === formationText(team.lineup.formation) || !taken.has(option.value),
            )}
            onValueChange={(text) => {
              const next = formationsFor(size).find(
                (formation) => formationText(formation) === text,
              )
              if (next) onChange(changeFormation(team, next))
            }}
          />
        </div>
        {/* The one in use is or is not the default: one switch, either way. */}
        <IconButton
          label={intl.formatMessage({ id: 'teamPage.formations.isDefault' })}
          aria-pressed={hasDefault && active === 0}
          data-testid="team-formation-default"
          onClick={() => {
            apply(
              hasDefault && active === 0
                ? clearDefaultFormation(team)
                : makeDefaultFormation(team, active),
            )
          }}
        >
          <Star aria-hidden="true" className={cn(hasDefault && active === 0 && 'fill-current')} />
        </IconButton>
      </div>
    </div>
  )
}
