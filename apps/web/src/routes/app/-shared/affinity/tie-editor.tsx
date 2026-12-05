import {
  bondOf,
  closenessOf,
  displayName,
  fullName,
  tieChoices,
  type Bond,
  type Bonds,
  type GroupId,
  type Player,
  type PlayerId,
  type TieChoice,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Ban, Heart, Minus, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { setTie, useMemberships, usePlayers } from '@/lib/data'
import { needlesOf, normalize } from '@/lib/search'
import { SearchBox } from '../data-table/search-box'
import { PlayerAvatar } from '../player-avatar'
import { useVirtualList } from '../virtual-list'

const looks = {
  together: {
    icon: Heart,
    label: 'ties.choice.together',
    on: 'bg-surface text-positive ring-2 ring-positive',
  },
  none: { icon: Minus, label: 'ties.choice.none', on: 'bg-surface text-text ring-2 ring-border' },
  apart: { icon: Ban, label: 'ties.choice.apart', on: 'bg-surface text-danger ring-2 ring-danger' },
} as const satisfies Record<TieChoice, { icon: LucideIcon; label: MessageKey; on: string }>

/** A row's usual height: two lines of text beside a 44px control. */
const rowHeight = 56

/** What the history says about two people, in one short line. */
export function evidenceOf(intl: ReturnType<typeof useIntl>, bond: Bond): string {
  const facts = [
    ...(bond.invited ? [intl.formatMessage({ id: 'ties.evidence.invited' })] : []),
    ...(bond.vouched ? [intl.formatMessage({ id: 'ties.evidence.vouched' })] : []),
    ...(bond.teammateMatches > 0
      ? [intl.formatMessage({ id: 'ties.evidence.matches' }, { count: bond.teammateMatches })]
      : []),
    ...(bond.sessionsTogether > 0
      ? [intl.formatMessage({ id: 'ties.evidence.sessions' }, { count: bond.sessionsTogether })]
      : []),
  ]
  return facts.length === 0
    ? intl.formatMessage({ id: 'ties.evidence.none' })
    : intl.formatList(facts, { type: 'unit' })
}

/**
 * The three levels as one row of radios: one tap sets a tie, arrows move
 * between them. Icons, so a row stays one line on a phone; each says its
 * level to screen readers and in a tooltip.
 */
export function TieToggle({
  name,
  value,
  onChange,
  testId,
}: {
  name: string
  value: TieChoice
  onChange: (choice: TieChoice) => void
  testId: string
}) {
  const intl = useIntl()
  const group = useId()
  return (
    <fieldset
      className="flex shrink-0 gap-0.5 rounded-full border border-border bg-surface-muted p-0.5"
      data-testid={testId}
    >
      <legend className="sr-only">
        <FormattedMessage id="ties.with" values={{ name }} />
      </legend>
      {tieChoices.map((choice) => {
        const { icon: Icon, label, on } = looks[choice]
        const text = intl.formatMessage({ id: label })
        const checked = value === choice
        return (
          <Tooltip key={choice} label={text}>
            <label
              data-testid={`${testId}-${choice}`}
              className={cn(
                'flex size-11 cursor-pointer items-center justify-center rounded-full md:size-9',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
                checked ? on : 'text-text-muted hover:bg-surface',
              )}
            >
              <input
                type="radio"
                name={group}
                value={choice}
                checked={checked}
                className="sr-only"
                onChange={() => {
                  onChange(choice)
                }}
              />
              <Icon
                aria-hidden="true"
                className={cn('size-4', checked && choice === 'together' && 'fill-current')}
              />
              <span className="sr-only">{text}</span>
            </label>
          </Tooltip>
        )
      })}
    </fieldset>
  )
}

/** A level as words, for who may see ties but not change them. */
export function TieLabel({ value }: { value: TieChoice }) {
  const { icon: Icon, label } = looks[value]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 text-sm',
        value === 'together' && 'text-positive',
        value === 'apart' && 'text-danger',
        value === 'none' && 'text-text-muted',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <FormattedMessage id={label} />
    </span>
  )
}

type Other = { player: Player; search: string }

function Row({
  groupId,
  playerId,
  other,
  bond,
  editable,
}: {
  groupId: GroupId
  playerId: PlayerId
  other: Player
  bond: Bond
  editable: boolean
}) {
  const intl = useIntl()
  const name = displayName(other)
  const value: TieChoice = bond.tie ?? 'none'
  return (
    <li className="flex min-h-14 min-w-0 items-center gap-3 py-1.5" data-testid={`tie-${other.id}`}>
      <PlayerAvatar player={other} size="sm" zoomable={false} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="truncate text-xs text-text-muted">{evidenceOf(intl, bond)}</p>
      </div>
      {editable ? (
        <TieToggle
          name={name}
          value={value}
          testId={`tie-toggle-${other.id}`}
          onChange={(kind) => {
            void setTie({ groupId, a: playerId, b: other.id, kind })
          }}
        />
      ) : (
        <TieLabel value={value} />
      )}
    </li>
  )
}

/** One part of the list, windowed: a group can be large and every row has three radios. */
function Part({
  title,
  others,
  groupId,
  playerId,
  bonds,
  editable,
}: {
  title: string | undefined
  others: readonly Other[]
  groupId: GroupId
  playerId: PlayerId
  bonds: Bonds
  editable: boolean
}) {
  const { ref, start, end } = useVirtualList({ count: others.length, estimate: rowHeight })
  if (others.length === 0) return null
  return (
    <section className="flex min-w-0 flex-col">
      {title === undefined ? null : (
        <h3 className="border-b border-border pb-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          {title}
        </h3>
      )}
      <ul ref={ref} className="grid grid-cols-1 gap-x-8 @3xl:grid-cols-2">
        {others.slice(start, end).map(({ player }) => (
          <Row
            key={player.id}
            groupId={groupId}
            playerId={playerId}
            other={player}
            bond={bondOf(bonds, playerId, player.id)}
            editable={editable}
          />
        ))}
      </ul>
    </section>
  )
}

/**
 * One player's ties with everyone else in the group, for organizers: a
 * search, then a row per person with what the history shows and the three
 * levels, set with one tap. Who already has a tie comes first, then who is
 * closest; inside a pelada its players come before the rest of the group.
 * The order is fixed while it is open, so a row never jumps away when it is
 * changed. Lays itself out by the room it gets: two columns where wide.
 */
export function TieEditor({
  groupId,
  playerId,
  bonds,
  editable,
  first,
  autoFocus = false,
}: {
  groupId: GroupId
  playerId: PlayerId
  bonds: Bonds
  /** Organizers with `ties.edit`; anyone else with `ties.view` reads the levels. */
  editable: boolean
  /** The people of the pelada it is opened from: they come first. */
  first?: readonly PlayerId[] | undefined
  /** Focus the search at once, in a sheet opened for this. Not on phones' first tap. */
  autoFocus?: boolean
}) {
  const intl = useIntl()
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const [query, setQuery] = useState('')
  /* Ordered once on open: a row must not jump away when it is changed. */
  const [order] = useState(() => {
    function strength(id: PlayerId): number {
      const bond = bondOf(bonds, playerId, id)
      return (bond.tie ? 100 : 0) + closenessOf(bond) * 20 + bond.teammateMatches / 100
    }
    const named = memberships.flatMap((membership) => {
      const player = players.get(membership.playerId)
      return player === undefined || player.id === playerId ? [] : [player]
    })
    return named
      .sort(
        (a, b) =>
          strength(b.id) - strength(a.id) || displayName(a).localeCompare(displayName(b), 'pt-BR'),
      )
      .map((player) => player.id)
  })
  const counts = useMemo(() => {
    let together = 0
    let apart = 0
    for (const membership of memberships) {
      const tie = bondOf(bonds, playerId, membership.playerId).tie
      if (tie === 'together') together++
      else if (tie === 'apart') apart++
    }
    return { together, apart }
  }, [memberships, bonds, playerId])

  const parts = useMemo(() => {
    const others = order.flatMap((id): Other[] => {
      const player = players.get(id)
      return player === undefined
        ? []
        : [{ player, search: normalize(`${displayName(player)} ${fullName(player)}`) }]
    })
    const needles = needlesOf(query)
    const found =
      needles.length === 0
        ? others
        : others.filter((other) => needles.every((needle) => other.search.includes(needle)))
    if (first === undefined) return { first: undefined, rest: found }
    const here = new Set(first)
    return {
      first: found.filter((other) => here.has(other.player.id)),
      rest: found.filter((other) => !here.has(other.player.id)),
    }
  }, [order, players, query, first])

  const nobody = (parts.first?.length ?? 0) + parts.rest.length === 0
  return (
    <div className="@container flex flex-col gap-3" data-testid="ties">
      <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
        <div className="relative @xl:w-80">
          <SearchBox
            query={query}
            onQueryChange={setQuery}
            testId="ties-search"
            label={intl.formatMessage({ id: 'ties.search' })}
            placeholder={intl.formatMessage({ id: 'ties.search' })}
            {...(autoFocus
              ? {
                  inputRef: (input: HTMLInputElement | null) => {
                    /* Phones would open the keyboard over the list they came to see. */
                    if (input && window.matchMedia('(pointer: fine)').matches) input.focus()
                  },
                }
              : {})}
          />
        </div>
        <p className="flex items-center gap-3 text-sm text-text-muted" data-testid="ties-counts">
          <span className="inline-flex items-center gap-1">
            <Heart aria-hidden="true" className="size-3.5 text-positive" />
            <FormattedMessage id="ties.count.together" values={{ count: counts.together }} />
          </span>
          <span className="inline-flex items-center gap-1">
            <Ban aria-hidden="true" className="size-3.5 text-danger" />
            <FormattedMessage id="ties.count.apart" values={{ count: counts.apart }} />
          </span>
        </p>
      </div>
      {nobody ? (
        <EmptyState title={intl.formatMessage({ id: 'ties.empty' })} />
      ) : (
        <>
          {parts.first === undefined ? null : (
            <Part
              title={intl.formatMessage({ id: 'ties.part.session' })}
              others={parts.first}
              groupId={groupId}
              playerId={playerId}
              bonds={bonds}
              editable={editable}
            />
          )}
          <Part
            title={
              parts.first === undefined || parts.first.length === 0
                ? undefined
                : intl.formatMessage({ id: 'ties.part.group' })
            }
            others={parts.rest}
            groupId={groupId}
            playerId={playerId}
            bonds={bonds}
            editable={editable}
          />
        </>
      )}
    </div>
  )
}
