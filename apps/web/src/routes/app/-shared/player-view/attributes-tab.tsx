import {
  attributesIn,
  detailValue,
  groupValue,
  groupsFor,
  type AttributeRef,
  type Membership,
  type Player,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { Section } from '../screen'
import { AttributeEditor } from '../skill/attribute-editor'
import { AttributeHelp } from '../skill/attribute-info'
import { ScoreBar } from '../skill/score-bar'
import { ScoreChip } from '../skill/score-chip'

/* Beside the editor the grid has a third less room, so it takes fewer columns. */
const gridColumns = {
  full: '@xl:grid-cols-2 @5xl:grid-cols-3 @6xl:grid-cols-4',
  beside: '@2xl:grid-cols-2 @6xl:grid-cols-3',
} as const

/** Every group with its details, side by side where the screen allows. */
function AttributeGrid({
  membership,
  player,
  room,
  onAttributeInfo,
}: {
  membership: Membership
  player: Player
  room: keyof typeof gridColumns
  onAttributeInfo: ((attribute: AttributeRef) => void) | undefined
}) {
  const format = useFormat()
  const { attributes } = membership
  return (
    <div className={cn('grid grid-cols-1 gap-4', gridColumns[room])} data-testid="attribute-list">
      {groupsFor(player.position).map((group) => {
        const value = groupValue(attributes, group)
        return (
          <Card
            key={group}
            className="flex flex-col gap-2"
            data-testid={`attribute-group-${group}`}
          >
            <h3 className="flex items-center justify-between gap-3 text-lg font-semibold">
              <span className="flex min-w-0 items-center gap-1.5">
                <FormattedMessage id={`attribute.group.${group}`} />
                <AttributeHelp attribute={{ kind: 'group', group }} onMore={onAttributeInfo} />
              </span>
              <ScoreChip value={value} />
            </h3>
            <dl className="flex flex-col gap-3">
              {attributesIn(group).map((detail) => {
                const score = detailValue(attributes, group, detail.name)
                return (
                  <div key={detail.name} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="flex min-w-0 items-center gap-1.5 text-text-muted">
                        <FormattedMessage id={`attribute.${detail.name}`} />
                        <AttributeHelp
                          attribute={{ kind: 'detail', group, name: detail.name }}
                          onMore={onAttributeInfo}
                        />
                      </dt>
                      <dd className="font-semibold tabular-nums">{format.score(score)}</dd>
                    </div>
                    <ScoreBar value={score} />
                  </div>
                )
              })}
            </dl>
          </Card>
        )
      })}
    </div>
  )
}

/**
 * Everyone reads the grid. Organizers also get the editor beside it: edits are
 * live, so the grid shows each one as it is made.
 */
export function AttributesTab({
  membership,
  player,
  canEdit,
  onAttributeInfo,
}: {
  membership: Membership | undefined
  player: Player
  canEdit: boolean
  /** Opens everything about an attribute where the host has room for it. */
  onAttributeInfo?: ((attribute: AttributeRef) => void) | undefined
}) {
  const intl = useIntl()
  if (!membership) {
    return <EmptyState title={intl.formatMessage({ id: 'profile.attributes.empty' })} />
  }
  const grid = (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-text-muted">
        <FormattedMessage id="profile.attributes.hint" />
      </p>
      <AttributeGrid
        membership={membership}
        player={player}
        room={canEdit ? 'beside' : 'full'}
        onAttributeInfo={onAttributeInfo}
      />
    </div>
  )
  if (!canEdit) return grid
  return (
    <div className="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-3">
      <div className="min-w-0 @4xl:col-span-2">{grid}</div>
      <Section title={intl.formatMessage({ id: 'profile.attributes.edit' })}>
        <Card>
          <AttributeEditor key={membership.id} membership={membership} player={player} />
        </Card>
      </Section>
    </div>
  )
}
