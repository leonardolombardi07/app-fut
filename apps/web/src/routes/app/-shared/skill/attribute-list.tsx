import {
  attributesIn,
  detailValue,
  groupValue,
  groupsFor,
  type Attributes,
  type Position,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { useFormat } from '@/lib/format'
import { AttributeHelp } from './attribute-info'
import { ScoreBar } from './score-bar'

/** A player's attributes to read: the groups first, each opening into its details. */
export function AttributeList({
  attributes,
  position,
}: {
  attributes: Attributes
  position: Position | undefined
}) {
  const format = useFormat()
  return (
    <ul className="divide-y divide-border" data-testid="attribute-list">
      {groupsFor(position).map((group) => (
        <li key={group}>
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 py-2">
              <span className="flex flex-1 items-center gap-1.5 font-semibold">
                <FormattedMessage id={`attribute.group.${group}`} />
                <AttributeHelp inline attribute={{ kind: 'group', group }} />
              </span>
              <span className="font-display text-2xl">
                {format.score(groupValue(attributes, group))}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 text-text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <dl className="flex flex-col gap-2 pb-3 pl-3 text-sm">
              {attributesIn(group).map((detail) => {
                const score = detailValue(attributes, group, detail.name)
                return (
                  <div key={detail.name} className="flex flex-col gap-1">
                    <div className="flex justify-between gap-3">
                      <dt className="flex items-center gap-1.5 text-text-muted">
                        <FormattedMessage id={`attribute.${detail.name}`} />
                        <AttributeHelp
                          inline
                          attribute={{ kind: 'detail', group, name: detail.name }}
                        />
                      </dt>
                      <dd className="font-semibold tabular-nums">{format.score(score)}</dd>
                    </div>
                    <ScoreBar value={score} />
                  </div>
                )
              })}
            </dl>
          </details>
        </li>
      ))}
    </ul>
  )
}
