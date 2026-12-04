import {
  defaultFormation,
  formationText,
  formationsFor,
  maxShapes,
  outfieldCount,
  reshapeLineup,
  shapeOfLineup,
  type Lineup,
  type Shape,
  type TeamFormations,
} from '@repo/domain'
import { Star } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { useFormationOptions } from './team-shape'

/** A lineup in a kept shape: the same people in the same slots, standing where the shape puts them. */
export function lineupIn(lineup: Lineup, shape: Shape): Lineup {
  const reshaped = reshapeLineup(lineup, shape.formation)
  return shape.spots === undefined ? reshaped : { ...reshaped, spots: shape.spots }
}

/**
 * A match side's size and formation, from the formations its team keeps.
 * Picking one changes only this lineup; a new formation, or the shape the
 * lineup was dragged into, is kept by the team too, and the one in use can
 * become the team's default. What is kept is the team's, written at once
 * (live, undoable); the lineup is whatever its editor does with it.
 *
 * Knows nothing of where the team lives, so a championship's roster can use
 * it as a pelada's team does.
 */
export function KeptFormations({
  teamName,
  lineup,
  kept,
  onLineup,
  onKeep,
  onDefault,
}: {
  teamName: string
  lineup: Lineup
  /** The team's formations. Absent: the team no longer has a page, and nothing is kept. */
  kept: TeamFormations | undefined
  onLineup: (lineup: Lineup) => void
  /** Keep this shape in the team's list. */
  onKeep: (shape: Shape) => void
  /** Make the kept formation at this index the team's default. */
  onDefault: (index: number) => void
}) {
  const intl = useIntl()
  const size = lineup.slots.length
  const options = useFormationOptions(size)
  const current = formationText(lineup.formation)
  /* The team's list is of its own size; a match played with more or fewer cannot use it. */
  const first = kept?.list[0]
  const teamSize = first === undefined ? undefined : outfieldCount(first.formation) + 1
  const fits = teamSize === size
  const list = fits ? (kept?.list ?? []) : []
  const hasDefault = kept?.hasDefault === true
  /* Two kept shapes may read the same, placed differently: where people stand tells them apart. */
  const same = list.flatMap((shape, index) =>
    formationText(shape.formation) === current ? [index] : [],
  )
  const spots = JSON.stringify(lineup.spots)
  const at = same.find((index) => JSON.stringify(list[index]?.spots) === spots) ?? same[0] ?? -1
  const isDefault = hasDefault && at === 0
  const room = list.length < maxShapes
  const taken = new Set(list.map((shape) => formationText(shape.formation)))

  return (
    <div className="flex flex-col gap-3" data-testid="kept-formations">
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
          onLineup(reshapeLineup(lineup, defaultFormation(next)))
        }}
      />

      {fits ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">
            <FormattedMessage id="team.formations.of" values={{ team: teamName }} />
          </span>
          <div
            role="radiogroup"
            aria-label={intl.formatMessage({ id: 'team.formations.of' }, { team: teamName })}
            className="flex flex-wrap gap-2"
          >
            {list.map((shape, index) => {
              const text = formationText(shape.formation)
              const chosen = index === at
              const marked = hasDefault && index === 0
              return (
                <button
                  /* Two may read the same: people placed differently in the same bands. */
                  key={index}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  data-testid={`kept-formation-${index}`}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold',
                    chosen
                      ? 'border-text bg-text text-surface'
                      : 'border-border hover:bg-surface-muted',
                  )}
                  onClick={() => {
                    onLineup(lineupIn(lineup, shape))
                  }}
                >
                  {marked ? <Star aria-hidden="true" className="size-3.5 fill-current" /> : null}
                  {text}
                  {marked ? (
                    <span className="text-xs font-normal opacity-80">
                      <FormattedMessage id="team.formations.default" />
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-text-muted">
            <FormattedMessage id="team.formations.match.hint" />
          </p>
        </div>
      ) : teamSize !== undefined ? (
        <p className="text-sm text-text-muted" data-testid="kept-formations-other-size">
          <FormattedMessage
            id="team.formations.otherSize"
            values={{ team: teamName, size: teamSize }}
          />
        </p>
      ) : null}

      <Combobox
        label={intl.formatMessage({ id: fits && room ? 'team.formations.new' : 'team.formation' })}
        value={at === -1 ? current : undefined}
        placeholder={intl.formatMessage({ id: 'team.formations.new.placeholder' })}
        data-testid="kept-formation-new"
        options={options.filter((option) => !taken.has(option.value))}
        onValueChange={(text) => {
          const formation = formationsFor(size).find((row) => formationText(row) === text)
          if (formation === undefined) return
          const next = reshapeLineup(lineup, formation)
          onLineup(next)
          /* Added from here, it is the team's as well as this match's. */
          if (fits && room) onKeep(shapeOfLineup(next))
        }}
      />

      {fits && at === -1 && room ? (
        /* Dragged into a shape the team does not keep: one tap keeps it. */
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          data-testid="kept-formation-keep"
          onClick={() => {
            onKeep(shapeOfLineup(lineup))
          }}
        >
          <FormattedMessage
            id="team.formations.keep"
            values={{ formation: current, team: teamName }}
          />
        </Button>
      ) : null}
      {fits && !room && at === -1 ? (
        <p className="text-xs text-text-muted">
          <FormattedMessage
            id="team.formations.full"
            values={{ team: teamName, count: maxShapes }}
          />
        </p>
      ) : null}

      {fits && at !== -1 ? (
        isDefault ? (
          <p
            className="inline-flex items-center gap-1.5 text-sm text-text-muted"
            data-testid="kept-formation-is-default"
          >
            <Star aria-hidden="true" className="size-4 fill-current" />
            <FormattedMessage
              id="team.formations.isDefaultOf"
              values={{ formation: current, team: teamName }}
            />
          </p>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            data-testid="kept-formation-default"
            onClick={() => {
              onDefault(at)
            }}
          >
            <Star aria-hidden="true" className="size-4" />
            <FormattedMessage
              id="team.formations.makeDefaultOf"
              values={{ formation: current, team: teamName }}
            />
          </Button>
        )
      ) : null}
    </div>
  )
}
