import {
  billingOf,
  attributesIn,
  detailValue,
  groupValue,
  isMinorOn,
  otherPositionsOf,
  shownAge,
  type AttributeGroup,
  type Attributes,
  type Instant,
  type Membership,
  type Player,
  type PlayerRecord,
  type SkillScore,
} from '@repo/domain'
import { ChevronDown, Star } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { now } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, unknownValue } from '@/lib/punctuation'
import { Flag } from '../country'
import { PlayerAvatar } from '../player-avatar'
import { sectionOf } from '../roster-section'
import { AttributeHelp } from '../skill/attribute-info'
import { seriesStyle } from './radar'
import { PositionAbbreviation } from '../position-abbreviation'

export type Contender = {
  player: Player
  name: string
  score: SkillScore | null
  attributes: Attributes
  record: PlayerRecord | undefined
  /** None for a guest of one session. */
  membership: Membership | undefined
}

type Pair<T> = readonly [T, T]

/** The leader's bar takes the colour of its side's line on the radar; a tie colours nobody. */
function Row({
  label,
  values,
  bars = false,
  small = false,
}: {
  label: ReactNode
  values: Pair<number | null>
  /** Out of 100, so drawn as well. */
  bars?: boolean
  small?: boolean
}) {
  const format = useFormat()
  const [a, b] = values
  function cell(value: number | null, other: number | null, side: 'left' | 'right') {
    const ahead = value !== null && other !== null && value > other
    return (
      <td className={cn('w-1/3 py-1.5 align-middle', side === 'left' ? 'text-right' : 'text-left')}>
        <span
          className={cn(
            'flex items-center gap-2',
            side === 'left' ? 'flex-row-reverse' : 'flex-row',
          )}
        >
          <span
            className={cn(
              'w-9 shrink-0 text-center tabular-nums',
              small ? 'text-sm' : 'text-lg',
              ahead ? 'font-bold' : 'text-text-muted',
            )}
          >
            {format.score(value)}
            {ahead ? (
              <span className="sr-only">
                {space}
                <FormattedMessage id="compare.ahead" />
              </span>
            ) : null}
          </span>
          {bars && value !== null ? (
            <progress
              aria-hidden="true"
              max={100}
              value={value}
              className={cn(
                'compare-bar h-2 min-w-0 flex-1',
                side === 'left' && '-scale-x-100',
                ahead ? seriesStyle[side === 'left' ? 0 : 1].bar : 'text-text-muted',
              )}
            />
          ) : null}
        </span>
      </td>
    )
  }
  return (
    <tr className="border-t border-border">
      {cell(a, b, 'left')}
      <th
        scope="row"
        className={cn(
          'px-1 text-center font-normal',
          small ? 'text-xs text-text-muted' : 'text-sm',
        )}
      >
        {label}
      </th>
      {cell(b, a, 'right')}
    </tr>
  )
}

function Face({ player, name }: { player: Player; name: string }) {
  return (
    <span className="flex min-w-0 items-center justify-center gap-2 text-sm">
      <PlayerAvatar player={player} size="sm" zoomable={false} />
      <span className="min-w-0 truncate font-semibold">{name}</span>
    </span>
  )
}

function Table({
  caption,
  captionHidden = false,
  names,
  faces,
  children,
}: {
  caption: ReactNode
  /** Where a heading above already says it. */
  captionHidden?: boolean
  names: Pair<string>
  /** Shown over the columns, where no key above is in sight to say whose side is whose. */
  faces?: Pair<Player>
  children: ReactNode
}) {
  return (
    <table className="w-full table-fixed">
      <caption
        className={cn(
          'pb-2 text-left text-sm font-semibold tracking-wide text-text-muted uppercase',
          captionHidden && 'sr-only',
        )}
      >
        {caption}
      </caption>
      <thead className={faces === undefined ? 'sr-only' : undefined}>
        <tr>
          <th scope="col" className="w-1/3 pb-2 font-normal">
            {faces === undefined ? names[0] : <Face player={faces[0]} name={names[0]} />}
          </th>
          <td />
          <th scope="col" className="w-1/3 pb-2 font-normal">
            {faces === undefined ? names[1] : <Face player={faces[1]} name={names[1]} />}
          </th>
        </tr>
      </thead>
      {children}
    </table>
  )
}

function GroupRows({
  group,
  pair,
  initiallyOpen,
}: {
  group: AttributeGroup
  pair: Pair<Contender>
  initiallyOpen: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const [a, b] = pair
  return (
    <>
      <Row
        bars
        values={[groupValue(a.attributes, group), groupValue(b.attributes, group)]}
        label={
          <span className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-expanded={open}
              data-testid={`compare-${group}`}
              className="inline-flex min-h-9 items-center gap-0.5"
              onClick={() => {
                setOpen(!open)
              }}
            >
              <FormattedMessage id={`attribute.group.${group}`} />
              <ChevronDown aria-hidden="true" className={cn('size-3.5', open && 'rotate-180')} />
            </button>
            <AttributeHelp inline attribute={{ kind: 'group', group }} />
          </span>
        }
      />
      {open
        ? attributesIn(group).map((detail) => (
            <Row
              key={detail.name}
              small
              bars
              values={[
                detailValue(a.attributes, group, detail.name),
                detailValue(b.attributes, group, detail.name),
              ]}
              label={
                <span className="inline-flex items-center gap-1.5">
                  <FormattedMessage id={`attribute.${detail.name}`} />
                  <AttributeHelp inline attribute={{ kind: 'detail', group, name: detail.name }} />
                </span>
              }
            />
          ))
        : null}
    </>
  )
}

/** On its own where the record would contradict numbers beside it (the duel reads a period). */
export function SkillsTable({
  pair,
  groups,
  captionHidden = false,
  open = false,
}: {
  pair: Pair<Contender>
  groups: readonly AttributeGroup[]
  captionHidden?: boolean
  /** Every group starts open, as under a radar of every attribute. */
  open?: boolean
}) {
  const [a, b] = pair
  return (
    <Table
      caption={<FormattedMessage id="compare.skills" />}
      captionHidden={captionHidden}
      names={[a.name, b.name]}
    >
      <tbody>
        <Row bars label={<FormattedMessage id="attribute.overall" />} values={[a.score, b.score]} />
        {groups.map((group) => (
          <GroupRows key={group} group={group} pair={pair} initiallyOpen={open} />
        ))}
      </tbody>
    </Table>
  )
}

function Stars({ count }: { count: number }) {
  return (
    <span className="inline-flex items-center gap-px">
      <span className="sr-only">
        <FormattedMessage id="profile.fact.weakFootValue" values={{ stars: count }} />
      </span>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={cn('size-3.5', star <= count ? 'fill-action text-action' : 'text-text-muted')}
        />
      ))}
    </span>
  )
}

type Fact = {
  id: string
  label: ReactNode
  value: (contender: Contender, at: Instant) => ReactNode
}

function useFacts(): readonly Fact[] {
  const intl = useIntl()
  function stars(count: number | undefined): ReactNode {
    return count === undefined ? null : <Stars count={count} />
  }
  /* A minor's body is nobody's business here: shown only for adults, as on the profile. */
  function adult(player: Player, at: Instant, value: ReactNode): ReactNode {
    return isMinorOn(player, at) ? null : value
  }
  return [
    {
      id: 'position',
      label: <FormattedMessage id="profile.fact.position" />,
      value: ({ player }) => <FormattedMessage id={`position.${player.position ?? 'none'}`} />,
    },
    {
      id: 'otherPositions',
      label: <FormattedMessage id="profile.fact.otherPositions" />,
      value: ({ player }) => {
        const others = otherPositionsOf(player)
        return others.length === 0
          ? null
          : others.map((position) => (
              <PositionAbbreviation key={position} position={position} size="sm" className="mr-1" />
            ))
      },
    },
    {
      id: 'country',
      label: <FormattedMessage id="profile.fact.country" />,
      value: ({ player }) =>
        player.country === undefined ? null : (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Flag code={player.country} />
            <span className="min-w-0 break-words">
              {intl.formatDisplayName(player.country, { type: 'region' }) ?? player.country}
            </span>
          </span>
        ),
    },
    {
      id: 'age',
      label: <FormattedMessage id="profile.fact.age" />,
      value: ({ player }, at) => {
        const age = shownAge(player, at)
        return age === null ? null : (
          <FormattedMessage id="profile.fact.ageValue" values={{ age }} />
        )
      },
    },
    {
      id: 'foot',
      label: <FormattedMessage id="profile.fact.foot" />,
      value: ({ player }) =>
        player.foot === undefined ? null : <FormattedMessage id={`foot.${player.foot}`} />,
    },
    {
      id: 'weakFoot',
      label: <FormattedMessage id="profile.fact.weakFoot" />,
      /* Whoever uses both feet has no weaker one. */
      value: ({ player }) => (player.foot === 'both' ? null : stars(player.weakFoot)),
    },
    {
      id: 'skillMoves',
      label: <FormattedMessage id="person.skillMoves" />,
      value: ({ player }) => stars(player.skillMoves),
    },
    {
      id: 'height',
      label: <FormattedMessage id="profile.fact.height" />,
      value: ({ player }, at) =>
        player.heightCm === undefined
          ? null
          : adult(
              player,
              at,
              <FormattedMessage id="profile.fact.heightValue" values={{ cm: player.heightCm }} />,
            ),
    },
    {
      id: 'weight',
      label: <FormattedMessage id="profile.fact.weight" />,
      value: ({ player }, at) =>
        player.weightKg === undefined
          ? null
          : adult(
              player,
              at,
              <FormattedMessage id="profile.fact.weightValue" values={{ kg: player.weightKg }} />,
            ),
    },
    {
      id: 'club',
      label: <FormattedMessage id="person.club" />,
      value: ({ player }) =>
        player.club === undefined ? null : <span className="break-words">{player.club}</span>,
    },
    {
      id: 'role',
      label: <FormattedMessage id="profile.fact.role" />,
      value: ({ membership }) =>
        membership === undefined ? null : (
          <FormattedMessage id={`profile.standing.${sectionOf(membership)}`} />
        ),
    },
    {
      id: 'billing',
      label: <FormattedMessage id="profile.fact.billing" />,
      value: ({ membership }) =>
        membership === undefined ? null : (
          <FormattedMessage id={`billing.${billingOf(membership)}`} />
        ),
    },
    {
      id: 'joined',
      label: <FormattedMessage id="profile.fact.joined" />,
      value: ({ membership }) =>
        membership === undefined
          ? null
          : intl.formatDate(membership.joinedAt, { month: 'short', year: 'numeric' }),
    },
  ]
}

/**
 * A fact neither has is left out; one only one has shows a dash for the
 * other. Nobody is ahead in any of it.
 */
export function AboutTable({ pair }: { pair: Pair<Contender> }) {
  const [at] = useState(now)
  const facts = useFacts()
  const [a, b] = pair
  const rows = facts.flatMap((fact) => {
    const values = [fact.value(a, at), fact.value(b, at)] as const
    return values[0] === null && values[1] === null ? [] : [{ ...fact, values }]
  })
  return (
    <Table
      caption={<FormattedMessage id="compare.about" />}
      names={[a.name, b.name]}
      faces={[a.player, b.player]}
    >
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className="border-t border-border"
            data-testid={`compare-about-${row.id}`}
          >
            <td className="w-1/3 py-2 text-center text-sm">{row.values[0] ?? unknownValue}</td>
            <th scope="row" className="px-1 text-center text-sm font-normal text-text-muted">
              {row.label}
            </th>
            <td className="w-1/3 py-2 text-center text-sm">{row.values[1] ?? unknownValue}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
