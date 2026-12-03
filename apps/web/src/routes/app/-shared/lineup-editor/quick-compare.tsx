import { Meter } from '@base-ui/react/meter'
import {
  fieldGroups,
  groupValue,
  groupsFor,
  type AttributeGroup,
  type SkillScore,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { type SquadPlayer } from '../use-squad'

type Row = {
  key: string
  label: MessageKey
  /** What the row is called, for screen readers: the short label is only for sight. */
  name: MessageKey
  scores: readonly [SkillScore | null, SkillScore | null]
}

/** Which side leads a row, if either. Unknown or equal: nobody. */
function leaderOf([a, b]: readonly [number | null, number | null]): 0 | 1 | undefined {
  if (a === null || b === null || a === b) return undefined
  return a > b ? 0 : 1
}

/** The groups worth comparing: a keeper's own when either keeps goal, the field's for both. */
function groupsOf(a: SquadPlayer, b: SquadPlayer): readonly AttributeGroup[] {
  const keepers = [a, b].filter((person) => person.position === 'goalkeeper').length
  if (keepers === 2) return groupsFor('goalkeeper')
  return keepers === 1 ? [...fieldGroups, ...groupsFor('goalkeeper')] : fieldGroups
}

/** A 0 to 100 bar that fills from `from`, so two meet in the middle. */
function Bar({
  value,
  from,
  lead,
}: {
  value: SkillScore | null
  from: 'left' | 'right'
  lead: boolean
}) {
  return (
    <Meter.Root value={value ?? 0} max={100} aria-hidden="true" className="min-w-0 flex-1">
      <Meter.Track
        className={cn(
          'h-1.5 overflow-hidden rounded-full bg-border',
          from === 'right' && '-scale-x-100',
        )}
      >
        {value === null ? null : (
          <Meter.Indicator
            className={cn('h-full rounded-full', lead ? 'bg-action' : 'bg-text-muted')}
          />
        )}
      </Meter.Track>
    </Meter.Root>
  )
}

/**
 * The light comparison of two players: their overall and main groups side by
 * side, bars meeting in the middle, the better of each row in bold with a
 * filled bar and its word for screen readers. The full one is in the panel.
 */
export function QuickCompare({ a, b }: { a: SquadPlayer; b: SquadPlayer }) {
  const intl = useIntl()
  const format = useFormat()
  const rows: Row[] = [
    {
      key: 'overall',
      label: 'quickCompare.overall',
      name: 'quickCompare.overall',
      scores: [a.score, b.score],
    },
    ...groupsOf(a, b).map((group): Row => ({
      key: group,
      label: `attribute.short.${group}`,
      name: `attribute.group.${group}`,
      scores: [groupValue(a.attributes, group), groupValue(b.attributes, group)],
    })),
  ]
  const people = [a, b] as const

  function cell(row: Row, leader: 0 | 1 | undefined, index: 0 | 1) {
    const score = row.scores[index]
    const lead = leader === index
    return (
      <td className={cn('py-0.5 tabular-nums', lead && 'font-bold')}>
        <span className={cn('flex items-center gap-2', index === 1 && 'flex-row-reverse')}>
          <span className="w-6 shrink-0 text-center">{format.score(score)}</span>
          <Bar value={score} from={index === 0 ? 'right' : 'left'} lead={lead} />
        </span>
        {lead ? (
          <span className="sr-only">
            {space}
            {intl.formatMessage({ id: 'quickCompare.leads' }, { name: people[index].name })}
          </span>
        ) : null}
      </td>
    )
  }

  return (
    <table className="w-full text-sm" data-testid="quick-compare">
      <caption className="sr-only">
        <FormattedMessage id="quickCompare.title" />
      </caption>
      <thead>
        <tr>
          <th scope="col" className="w-1/3 truncate pb-1 text-left font-semibold">
            {a.name}
          </th>
          <th scope="col" className="pb-1">
            <span className="sr-only">
              <FormattedMessage id="team.compare.what" />
            </span>
          </th>
          <th scope="col" className="w-1/3 truncate pb-1 text-right font-semibold">
            {b.name}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const leader = leaderOf(row.scores)
          return (
            <tr key={row.key}>
              {cell(row, leader, 0)}
              <th
                scope="row"
                className="px-2 py-0.5 text-center text-xs font-semibold text-text-muted"
              >
                <span aria-hidden="true">
                  <FormattedMessage id={row.label} />
                </span>
                <span className="sr-only">
                  <FormattedMessage id={row.name} />
                </span>
              </th>
              {cell(row, leader, 1)}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
