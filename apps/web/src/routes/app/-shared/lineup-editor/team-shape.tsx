import {
  defaultFormation,
  formationText,
  formationsFor,
  reshapeLineup,
  usualFormations,
  type Formation,
  type Lineup,
  type TeamSize,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'

/**
 * Every formation a team of this size can play, as combobox options: the usual
 * ones first, then every other by its number of lines (hundreds for an eleven).
 */
export function useFormationOptions(size: TeamSize): readonly ComboboxOption<string>[] {
  const intl = useIntl()
  return useMemo(() => {
    const usual = usualFormations(size)
    const known = new Set(usual.map(formationText))
    const byLines = new Map<number, Formation[]>()
    for (const formation of formationsFor(size)) {
      if (known.has(formationText(formation))) continue
      byLines.set(formation.length, [...(byLines.get(formation.length) ?? []), formation])
    }
    const groups = [
      { label: intl.formatMessage({ id: 'team.formation.usual' }), formations: usual },
      ...[...byLines].map(([lines, formations]) => ({
        label: intl.formatMessage({ id: 'team.formation.lines' }, { lines }),
        formations,
      })),
    ]
    return groups.flatMap((group) =>
      group.formations.map((formation) => ({
        value: formationText(formation),
        label: formationText(formation),
        group: group.label,
      })),
    )
  }, [size, intl])
}

/** A team's size and formation. Playing with more or fewer is per team, and applies at once. */
export function TeamShape({
  lineup,
  onChange,
}: {
  lineup: Lineup
  onChange: (lineup: Lineup) => void
}) {
  const intl = useIntl()
  const size = lineup.slots.length
  const options = useFormationOptions(size)
  return (
    <div className="flex flex-col gap-3">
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
          onChange(reshapeLineup(lineup, defaultFormation(next)))
        }}
      />
      <Combobox
        label={intl.formatMessage({ id: 'team.formation' })}
        value={formationText(lineup.formation)}
        data-testid="team-formation"
        options={options}
        onValueChange={(text) => {
          const next = formationsFor(size).find((formation) => formationText(formation) === text)
          if (next) onChange(reshapeLineup(lineup, next))
        }}
      />
    </div>
  )
}
