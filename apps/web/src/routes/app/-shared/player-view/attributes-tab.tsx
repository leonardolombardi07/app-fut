import {
  attributesIn,
  detailValue,
  groupValue,
  groupsFor,
  type AttributeDiff,
  type AttributeRef,
  type Membership,
  type Player,
} from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { coreSubject, useMemberships, usePlayers } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { Section } from '../screen'
import { AttributeEditor } from '../skill/attribute-editor'
import { GuideHelp } from '../skill/attribute-guide/guide-help'
import { AttributeHelp } from '../skill/attribute-info'
import { type RatedPeer } from '../skill/place-in-group'
import { ScoreBar } from '../skill/score-bar'
import { ScoreChange } from '../skill/score-change'
import { ScoreChip } from '../skill/score-chip'

/* Beside the editor the grid has a third less room, so it takes fewer columns. */
const gridColumns = {
  full: '@xl:grid-cols-2 @5xl:grid-cols-3 @6xl:grid-cols-4',
  beside: '@2xl:grid-cols-2 @6xl:grid-cols-3',
} as const

function AttributeGrid({
  membership,
  player,
  room,
  diff,
  onAttributeInfo,
}: {
  membership: Membership
  player: Player
  /** The last snapshot against the one before: how each number moved. */
  diff: AttributeDiff | undefined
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
              <span className="flex items-center gap-1.5">
                <ScoreChange change={diff?.get(group)} />
                <ScoreChip value={value} />
              </span>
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
                      <dd className="flex items-center gap-1.5 font-semibold tabular-nums">
                        {attributes[group]?.kind === 'detailed' ? (
                          <ScoreChange change={diff?.get(detail.name)} size="sm" />
                        ) : null}
                        {format.score(score)}
                      </dd>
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
 * Only an organizer's editor reads the rest of the group: each number then
 * says where it sits among theirs. Once per tab, never per slider.
 */
function EditorWithGroup({ membership, player }: { membership: Membership; player: Player }) {
  const memberships = useMemberships(membership.groupId)
  const players = usePlayers([coreSubject(membership.groupId)])
  const peers = useMemo(() => {
    const found: RatedPeer[] = []
    for (const each of memberships) {
      if (each.id === membership.id) continue
      found.push({ attributes: each.attributes, position: players.get(each.playerId)?.position })
    }
    return found
  }, [memberships, players, membership.id])
  return (
    <AttributeEditor key={membership.id} membership={membership} player={player} peers={peers} />
  )
}

/** Organizers also get the editor beside the grid: edits are live, so the grid shows each one as it is made. */
export function AttributesTab({
  membership,
  player,
  canEdit,
  onAttributeInfo,
  onHistory,
  diff,
}: {
  membership: Membership | undefined
  player: Player
  canEdit: boolean
  /** Opens everything about an attribute where the host has room for it. */
  onAttributeInfo?: ((attribute: AttributeRef) => void) | undefined
  onHistory?: (() => void) | undefined
  diff?: AttributeDiff | undefined
}) {
  const intl = useIntl()
  if (!membership) {
    return <EmptyState title={intl.formatMessage({ id: 'profile.attributes.empty' })} />
  }
  const grid = (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-text-muted">
          <FormattedMessage id="profile.attributes.hint" />
          <GuideHelp />
        </p>
        {onHistory === undefined ? null : (
          <Button
            variant="secondary"
            size="sm"
            className="max-md:min-h-11"
            data-testid="attribute-history-open"
            onClick={onHistory}
          >
            <History aria-hidden="true" className="size-4" />
            <FormattedMessage id="snapshot.history.open" />
          </Button>
        )}
      </div>
      <AttributeGrid
        membership={membership}
        player={player}
        room={canEdit ? 'beside' : 'full'}
        diff={diff}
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
          <EditorWithGroup membership={membership} player={player} />
        </Card>
      </Section>
    </div>
  )
}
