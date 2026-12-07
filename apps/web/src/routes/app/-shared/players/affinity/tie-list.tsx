import { bondOf, displayName, type Bonds, type GroupId, type PlayerId } from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { setTie, usePlayers } from '@/lib/data'
import { evidenceOf, TieLabel, TieToggle } from '../../affinity/tie-editor'
import { PlayerAvatar } from '../../player-avatar'
import { Faces } from '../../stats/faces'
import { useVirtualList } from '../../virtual-list'
import { closestOf, matches, pairInLevel, type Pair, type Person, type Tallies } from './people'
import { type Level } from '../search'

/** A row's usual height: two lines of text beside a 44px control. */
const rowHeight = 56

/**
 * What the list shows, fixed when the level changes or a sheet closes: a tie
 * changed here stays where it was, at its new level, so a row never jumps away
 * under the finger. The levels drawn are always the live ones.
 */
type Frozen = { level: Level | undefined; version: number; pairs: readonly Pair[] }

/**
 * Every declared tie of the group, as pairs with what the history says and the
 * three levels; or, under "sem afinidade definida", the people nothing has been
 * said about, each opening their own editor. Lays itself out by the room it
 * gets: two columns where wide.
 */
export function TieList({
  groupId,
  people,
  pairs,
  tallies,
  bonds,
  level,
  query,
  editable,
  version,
  onOpenPlayer,
}: {
  groupId: GroupId
  people: readonly Person[]
  pairs: readonly Pair[]
  tallies: Tallies
  bonds: Bonds
  level: Level | undefined
  query: string
  editable: boolean
  /** Bumped when a sheet that may add ties closes: the list takes them in. */
  version: number
  onOpenPlayer: (id: PlayerId) => void
}) {
  const intl = useIntl()
  const [frozen, setFrozen] = useState<Frozen>(() => ({
    level,
    version,
    pairs: pairs.filter((pair) => pairInLevel(level, pair.kind)),
  }))
  if (frozen.level !== level || frozen.version !== version) {
    setFrozen({ level, version, pairs: pairs.filter((pair) => pairInLevel(level, pair.kind)) })
  }

  if (level === 'sem') {
    return (
      <Unset
        people={people}
        tallies={tallies}
        bonds={bonds}
        query={query}
        version={version}
        onOpenPlayer={onOpenPlayer}
      />
    )
  }

  /* What appeared since (another organizer) joins at the end; nothing already shown moves. */
  const kept = new Set(frozen.pairs.map((pair) => pair.key))
  const shown = [
    ...frozen.pairs,
    ...pairs.filter((pair) => !kept.has(pair.key) && pairInLevel(level, pair.kind)),
  ]
  const found = shown.filter((pair) => matches(query, pair.a, pair.b))
  if (shown.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'affinity.empty' })}
        description={intl.formatMessage({ id: 'affinity.empty.hint' })}
      />
    )
  }
  if (found.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'affinity.empty.filter' })} />
  }
  const shared = { groupId, bonds, editable }
  if (level !== undefined) return <PairPart pairs={found} title={undefined} {...shared} />
  return (
    <>
      <PairPart
        title={intl.formatMessage({ id: 'ties.choice.together' })}
        pairs={found.filter((pair) => pair.kind === 'together')}
        {...shared}
      />
      <PairPart
        title={intl.formatMessage({ id: 'ties.choice.apart' })}
        pairs={found.filter((pair) => pair.kind === 'apart')}
        {...shared}
      />
    </>
  )
}

function PartTitle({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="flex items-baseline gap-2 border-b border-border pb-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
      {title}
      <span className="font-normal tabular-nums">{count}</span>
    </h2>
  )
}

/** One part of the list, windowed: a group can have hundreds of ties, each with three radios. */
function PairPart({
  title,
  pairs,
  groupId,
  bonds,
  editable,
}: {
  title: string | undefined
  pairs: readonly Pair[]
  groupId: GroupId
  bonds: Bonds
  editable: boolean
}) {
  const { ref, start, end } = useVirtualList({ count: pairs.length, estimate: rowHeight })
  // Read once here: a row scrolled into view would otherwise mount a live query of its own.
  const players = usePlayers()
  if (pairs.length === 0) return null
  return (
    <section className="flex min-w-0 flex-col" data-testid="affinity-pairs">
      {title === undefined ? null : <PartTitle title={title} count={pairs.length} />}
      <ul ref={ref} className="grid grid-cols-1 gap-x-8 @3xl/views:grid-cols-2">
        {pairs.slice(start, end).map((pair) => (
          <PairRow
            key={pair.key}
            pair={pair}
            groupId={groupId}
            bonds={bonds}
            editable={editable}
            players={players}
          />
        ))}
      </ul>
    </section>
  )
}

function PairRow({
  pair,
  groupId,
  bonds,
  editable,
  players,
}: {
  pair: Pair
  groupId: GroupId
  bonds: Bonds
  editable: boolean
  players: ReturnType<typeof usePlayers>
}) {
  const intl = useIntl()
  const { a, b } = pair
  const bond = bondOf(bonds, a.player.id, b.player.id)
  const names = intl.formatMessage(
    { id: 'affinity.pair' },
    { a: displayName(a.player), b: displayName(b.player) },
  )
  return (
    <li
      className="flex min-h-14 min-w-0 items-center gap-3 border-b border-border py-1.5"
      data-testid={`affinity-pair-${pair.key}`}
    >
      <Faces ids={[a.player.id, b.player.id]} players={players} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm leading-snug font-semibold">{names}</p>
        <p className="truncate text-xs text-text-muted">{evidenceOf(intl, bond)}</p>
      </div>
      {editable ? (
        <TieToggle
          name={names}
          value={bond.tie ?? 'none'}
          testId={`affinity-toggle-${pair.key}`}
          onChange={(kind) => {
            void setTie({ groupId, a: a.player.id, b: b.player.id, kind })
          }}
        />
      ) : (
        <TieLabel value={bond.tie ?? 'none'} />
      )}
    </li>
  )
}

/** Who nothing has been said about: each opens their own editor, with the closest first. */
function Unset({
  people,
  tallies,
  bonds,
  query,
  version,
  onOpenPlayer,
}: {
  people: readonly Person[]
  tallies: Tallies
  bonds: Bonds
  query: string
  version: number
  onOpenPlayer: (id: PlayerId) => void
}) {
  const intl = useIntl()
  /* Fixed like the pairs: someone given a tie in their sheet stays until it closes. */
  const [frozen, setFrozen] = useState(() => ({
    version,
    people: people.filter((person) => !tallies.withTie.has(person.player.id)),
  }))
  if (frozen.version !== version) {
    setFrozen({
      version,
      people: people.filter((person) => !tallies.withTie.has(person.player.id)),
    })
  }
  const kept = new Set(frozen.people.map((person) => person.player.id))
  const shown = [
    ...frozen.people,
    ...people.filter(
      (person) => !kept.has(person.player.id) && !tallies.withTie.has(person.player.id),
    ),
  ]
  const found = shown.filter((person) => matches(query, person))
  const { ref, start, end } = useVirtualList({ count: found.length, estimate: rowHeight })
  if (shown.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'affinity.empty.unset' })} />
  }
  if (found.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'affinity.empty.filter' })} />
  }
  return (
    <section className="flex min-w-0 flex-col" data-testid="affinity-unset">
      <ul ref={ref} className="grid grid-cols-1 gap-x-8 @3xl/views:grid-cols-2">
        {found.slice(start, end).map(({ player }) => (
          <li key={player.id} className="border-b border-border">
            <button
              type="button"
              data-testid={`affinity-unset-${player.id}`}
              className="flex min-h-14 w-full min-w-0 items-center gap-3 py-1.5 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              onClick={() => {
                onOpenPlayer(player.id)
              }}
            >
              <PlayerAvatar player={player} size="sm" zoomable={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{displayName(player)}</span>
                <Closest bonds={bonds} id={player.id} people={people} />
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The person's closest by the history, with what shows it: who to decide about first. */
function Closest({ bonds, id, people }: { bonds: Bonds; id: PlayerId; people: readonly Person[] }) {
  const intl = useIntl()
  const closest = closestOf(bonds, id, people)
  return (
    <span className="block truncate text-xs text-text-muted">
      {closest === undefined ? (
        <FormattedMessage id="ties.evidence.none" />
      ) : (
        <FormattedMessage
          id="affinity.unset.closest"
          values={{
            name: displayName(closest.player),
            evidence: evidenceOf(intl, bondOf(bonds, id, closest.player.id)),
          }}
        />
      )}
    </span>
  )
}
