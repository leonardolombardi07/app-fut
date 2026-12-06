import {
  AttributeGroup,
  attributeKeysFor,
  attributeTimeline,
  attributesIn,
  changesByPlayer,
  displayName,
  groupsFor,
  historyOf,
  scoreAt,
  snapshotDiff,
  type AttributeChange,
  type AttributeHistory,
  type AttributeKey,
  type AttributeSnapshot,
  type GroupId,
  type Player,
  type PlayerId,
  type Position,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { useAttributeChanges, useMemberships, useNow, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, space } from '@/lib/punctuation'
import { ChipDivider, SmallChip } from '../../data-table/chips'
import { PlayerAvatar } from '../../player-avatar'
import { ScoreChange } from '../score-change'
import { HistoryChart, swatches, type Series } from './history-chart'
import { StripArrows } from '@/components/ui/strip-arrows'

/*
 * Everyone's attribute snapshots, browsed one player at a time: the
 * evolution of any number as a chart, against up to two other players, and
 * every save, newest first, with how each number moved against the save
 * before it (docs/architecture.md section 18, "Attribute snapshots").
 */

function isGroup(key: AttributeKey): key is AttributeGroup {
  return AttributeGroup.safeParse(key).success
}

/** The words for a number of the attributes. */
function keyLabel(key: AttributeKey): MessageKey {
  if (key === 'overall') return 'attribute.table.general'
  return isGroup(key) ? `attribute.group.${key}` : `attribute.${key}`
}

/** The group a number belongs to; the overall belongs to none. */
function groupOfKey(key: AttributeKey): AttributeGroup | undefined {
  if (key === 'overall') return undefined
  const group = AttributeGroup.safeParse(key)
  if (group.success) return group.data
  return AttributeGroup.options.find((each) =>
    attributesIn(each).some((detail) => detail.name === key),
  )
}

type Person = { player: Player; history: AttributeHistory; joinedAt: string | undefined }

/**
 * A player's history, with what they were rated when nobody has saved them
 * yet: their current attributes, as the rating they started from.
 */
function personOf(
  player: Player,
  changes: readonly AttributeChange[] | undefined,
  membership: { attributes: AttributeSnapshot['attributes']; joinedAt: string } | undefined,
): Person {
  const history = historyOf(changes ?? [])
  const fallback =
    history.snapshots.length === 0 &&
    history.initial === null &&
    membership &&
    Object.keys(membership.attributes).length > 0
      ? { initial: membership.attributes, snapshots: [] }
      : history
  return { player, history: fallback, joinedAt: membership?.joinedAt }
}

/** The numbers a snapshot moved, at the player's position; a group's details only when it is detailed. */
function movesOf(snapshot: AttributeSnapshot, position: Position | undefined) {
  const diff = snapshotDiff(snapshot, position)
  return attributeKeysFor(position).flatMap((key) => {
    const move = diff.get(key)
    if (!move || move.delta === 0) return []
    const group = groupOfKey(key)
    const detail = key !== 'overall' && group !== undefined && key !== group
    if (detail && snapshot.attributes[group]?.kind !== 'detailed') return []
    return [{ key, detail, ...move }]
  })
}

/** "qui., 3 de dez.", with the year when it is not this one: a history spans years. */
function useDay() {
  const intl = useIntl()
  const year = new Date(useNow()).getFullYear()
  return function day(instant: string): string {
    return intl.formatDate(instant, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(new Date(instant).getFullYear() === year ? {} : { year: 'numeric' }),
    })
  }
}

function SnapshotItem({
  snapshot,
  position,
  players,
  batchSize,
}: {
  snapshot: AttributeSnapshot
  position: Position | undefined
  players: ReadonlyMap<PlayerId, Player>
  batchSize: number
}) {
  const intl = useIntl()
  const format = useFormat()
  const day = useDay()
  const moves = movesOf(snapshot, position)
  const first = snapshot.previous === null
  const names = snapshot.by.map((id) => {
    const player = players.get(id)
    return player ? displayName(player) : ''
  })
  const how =
    snapshot.batchId === undefined
      ? intl.formatMessage({ id: 'snapshot.history.live' })
      : batchSize > 1
        ? intl.formatMessage({ id: 'snapshot.history.batch' }, { count: batchSize - 1 })
        : undefined
  const overall = scoreAt(snapshot.attributes, 'overall', position)
  return (
    <li className="flex flex-col gap-2 py-3" data-testid="attribute-snapshot">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-semibold">
          {day(snapshot.at)}
          <span className="font-normal text-text-muted">
            {dot}
            {format.time(snapshot.at)}
          </span>
        </p>
        <p className="text-sm text-text-muted">
          {[
            intl.formatMessage({ id: 'snapshot.history.by' }, { names: intl.formatList(names) }),
            how,
          ]
            .filter((part) => part !== undefined)
            .join(dot)}
        </p>
      </div>
      {first ? (
        <p className="text-sm">
          <FormattedMessage id="snapshot.history.first" />
          {dot}
          <FormattedMessage id="attribute.table.general" />
          {space}
          {format.score(overall)}
        </p>
      ) : moves.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="snapshot.history.unchanged" />
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {moves.map((move) => (
            <li
              key={move.key}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border border-border px-2 text-sm leading-7',
                move.key === 'overall' && 'bg-surface-muted font-semibold',
                move.detail && 'text-text-muted',
              )}
            >
              <FormattedMessage id={keyLabel(move.key)} />
              <span className="tabular-nums">
                <FormattedMessage
                  id="snapshot.history.move"
                  values={{ from: format.score(move.from), to: format.score(move.to) }}
                />
              </span>
              <ScoreChange change={move} size="sm" />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** Who is drawn and in which colour: the player first, then those compared, in the order picked. */
function LegendItem({
  name,
  slot,
  onRemove,
}: {
  name: string
  slot: 1 | 2 | 3
  onRemove?: () => void
}) {
  const intl = useIntl()
  return (
    <li className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border pr-1 pl-3 text-sm md:min-h-8">
      <span aria-hidden="true" className={cn('h-0.5 w-4 rounded-full', swatches[slot])} />
      <span className="max-w-40 truncate">{name}</span>
      {onRemove === undefined ? (
        <span className="w-2" />
      ) : (
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted md:size-7"
          aria-label={intl.formatMessage({ id: 'snapshot.history.compare.remove' }, { name })}
          data-testid="attribute-history-compare-remove"
          onClick={onRemove}
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </li>
  )
}

export function AttributeHistoryView({
  groupId,
  playerId,
  compare: initialCompare = [],
}: {
  groupId: GroupId
  playerId: PlayerId
  /** Who it starts compared with. */
  compare?: readonly PlayerId[]
}) {
  const intl = useIntl()
  const format = useFormat()
  const day = useDay()
  const end = useNow()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const changes = useAttributeChanges(groupId)
  const [key, setKey] = useState<AttributeKey>('overall')
  const [compare, setCompare] = useState<readonly PlayerId[]>(initialCompare.slice(0, 2))

  const byPlayer = useMemo(() => changesByPlayer(changes), [changes])
  const membershipOf = useMemo(
    () => new Map(memberships.map((membership) => [membership.playerId, membership])),
    [memberships],
  )
  /* Every save, by batch, to say how many people were saved together. */
  const batchSizes = useMemo(() => {
    const sizes = new Map<string, number>()
    for (const change of changes) {
      if (change.batchId !== undefined)
        sizes.set(change.batchId, (sizes.get(change.batchId) ?? 0) + 1)
    }
    return sizes
  }, [changes])

  const player = players.get(playerId)
  if (!player) return null
  const subject = personOf(player, byPlayer.get(playerId), membershipOf.get(playerId))
  const others = compare.flatMap((id) => {
    const other = players.get(id)
    return other ? [personOf(other, byPlayer.get(id), membershipOf.get(id))] : []
  })
  const position = player.position
  const group = groupOfKey(key)

  const series: Series[] = [subject, ...others].map((person, index) => ({
    id: person.player.id,
    name: displayName(person.player),
    points: attributeTimeline(person.history, key, person.player.position, person.joinedAt),
    slot: index === 0 ? 1 : index === 1 ? 2 : 3,
  }))
  const drawn = series.filter((each) => each.points.length > 0)
  const snapshots = [...subject.history.snapshots].reverse()
  const candidates = memberships
    .filter(
      (membership) =>
        membership.playerId !== playerId &&
        !compare.includes(membership.playerId) &&
        Object.keys(membership.attributes).length > 0,
    )
    .flatMap((membership) => {
      const other = players.get(membership.playerId)
      return other ? [other] : []
    })
    .sort((a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR'))

  return (
    <div className="@container flex flex-col gap-5" data-testid="attribute-history">
      <section className="flex flex-col gap-3">
        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'snapshot.history.what' })}
          className="scroll-strip -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        >
          <SmallChip
            active={key === 'overall'}
            testId="attribute-history-key-overall"
            onClick={() => {
              setKey('overall')
            }}
          >
            <FormattedMessage id="attribute.table.general" />
          </SmallChip>
          <ChipDivider />
          {groupsFor(position).map((each) => (
            <SmallChip
              key={each}
              active={key === each || group === each}
              testId={`attribute-history-key-${each}`}
              onClick={() => {
                setKey(each)
              }}
            >
              <FormattedMessage id={`attribute.group.${each}`} />
            </SmallChip>
          ))}
          <StripArrows />
        </div>
        {group === undefined ? null : (
          <div
            role="group"
            aria-label={intl.formatMessage(
              { id: 'snapshot.history.details' },
              { group: intl.formatMessage({ id: `attribute.group.${group}` }) },
            )}
            className="scroll-strip -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          >
            {attributesIn(group).map((detail) => (
              <SmallChip
                key={detail.name}
                active={key === detail.name}
                testId={`attribute-history-key-${detail.name}`}
                onClick={() => {
                  setKey(key === detail.name ? group : detail.name)
                }}
              >
                <FormattedMessage id={`attribute.${detail.name}`} />
              </SmallChip>
            ))}
            <StripArrows />
          </div>
        )}

        <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-end">
          <ul
            aria-label={intl.formatMessage({ id: 'snapshot.history.legend' })}
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            {series.map((each, index) => (
              <LegendItem
                key={each.id}
                name={each.name}
                slot={each.slot}
                {...(index === 0
                  ? {}
                  : {
                      onRemove: () => {
                        setCompare(compare.filter((id) => id !== each.id))
                      },
                    })}
              />
            ))}
          </ul>
          <div className="@2xl:w-64">
            {/* Drawn anew after each pick: it chooses someone to add, and holds no value. */}
            <Combobox
              key={compare.join(' ')}
              label={intl.formatMessage({ id: 'snapshot.history.compare' })}
              {...(compare.length >= 2
                ? { hint: intl.formatMessage({ id: 'snapshot.history.compare.full' }) }
                : {})}
              value={undefined}
              placeholder={intl.formatMessage({ id: 'snapshot.history.compare.choose' })}
              disabled={compare.length >= 2}
              data-testid="attribute-history-compare"
              options={candidates.map((other) => ({
                value: other.id,
                label: displayName(other),
                media: <PlayerAvatar player={other} size="sm" zoomable={false} />,
              }))}
              onValueChange={(id) => {
                setCompare([...compare, id].slice(0, 2))
              }}
            />
          </div>
        </div>

        {drawn.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id="snapshot.history.unknown"
              values={{ attribute: intl.formatMessage({ id: keyLabel(key) }) }}
            />
          </p>
        ) : (
          <HistoryChart series={drawn} end={end} />
        )}
      </section>

      <section className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          {/* How versions work is there to look up, not to read every time. */}
          <div className="flex items-center gap-1">
            <h3 className="text-lg font-semibold">
              <FormattedMessage id="snapshot.history.saves" />
            </h3>
            <FieldHelp
              label={intl.formatMessage({ id: 'snapshot.history.saves' })}
              help={intl.formatMessage({ id: 'snapshot.history.hint' })}
            />
          </div>
          <span className="text-sm font-normal text-text-muted">
            <FormattedMessage
              id="snapshot.history.count"
              values={{ count: subject.history.snapshots.length }}
            />
          </span>
        </div>
        {snapshots.length === 0 && subject.history.initial === null ? (
          <EmptyState title={intl.formatMessage({ id: 'snapshot.history.empty' })} />
        ) : (
          <ol className="divide-y divide-border">
            {snapshots.map((snapshot) => (
              <SnapshotItem
                key={snapshot.key}
                snapshot={snapshot}
                position={position}
                players={players}
                batchSize={
                  snapshot.batchId === undefined ? 1 : (batchSizes.get(snapshot.batchId) ?? 1)
                }
              />
            ))}
            {subject.history.initial === null ? null : (
              <li className="flex flex-col gap-1 py-3" data-testid="attribute-snapshot-initial">
                <p className="font-semibold">
                  <FormattedMessage id="snapshot.history.initial" />
                  {subject.joinedAt === undefined ? null : (
                    <span className="font-normal text-text-muted">
                      {dot}
                      {day(subject.joinedAt)}
                    </span>
                  )}
                </p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage id="snapshot.history.initial.description" />
                  {dot}
                  <FormattedMessage id="attribute.table.general" />
                  {space}
                  {format.score(scoreAt(subject.history.initial, 'overall', position))}
                </p>
              </li>
            )}
          </ol>
        )}
      </section>
    </div>
  )
}
