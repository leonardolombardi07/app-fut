import {
  attributesIn,
  detailValue,
  groupValue,
  shownAge,
  type AttributeGroup,
  type Attributes,
  type Player,
  type PlayerRecord,
  type SkillScore,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { now } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, unknownValue } from '@/lib/punctuation'
import { Flag } from '../country'
import { AttributeHelp } from '../skill/attribute-info'

export type Contender = {
  player: Player
  name: string
  score: SkillScore | null
  attributes: Attributes
  record: PlayerRecord | undefined
}

type Pair<T> = readonly [T, T]

/** One number for each, the higher one bold and marked for a screen reader. */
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
            /* A picture of the number beside it. */
            <progress
              aria-hidden="true"
              max={100}
              value={value}
              className={cn(
                'compare-bar h-2 min-w-0 flex-1',
                side === 'left' && '-scale-x-100',
                ahead ? 'text-text' : 'text-text-muted',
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

function Table({
  caption,
  captionHidden = false,
  names,
  children,
}: {
  caption: ReactNode
  /** Where a heading above already says it. */
  captionHidden?: boolean
  names: Pair<string>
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
      <thead className="sr-only">
        <tr>
          <th scope="col">{names[0]}</th>
          <td />
          <th scope="col">{names[1]}</th>
        </tr>
      </thead>
      {children}
    </table>
  )
}

function GroupRows({ group, pair }: { group: AttributeGroup; pair: Pair<Contender> }) {
  const [open, setOpen] = useState(false)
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

/**
 * Level and the attribute groups, each opening to its details. On its own
 * where the record would contradict numbers beside it (the duel reads a period).
 */
export function SkillsTable({
  pair,
  groups,
  captionHidden = false,
}: {
  pair: Pair<Contender>
  groups: readonly AttributeGroup[]
  captionHidden?: boolean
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
          <GroupRows key={group} group={group} pair={pair} />
        ))}
      </tbody>
    </Table>
  )
}

/** Two players side by side: level, the groups with their details, and their record. */
export function Comparison({
  pair,
  groups,
}: {
  pair: Pair<Contender>
  groups: readonly AttributeGroup[]
}) {
  const intl = useIntl()
  const [at] = useState(now)
  const [a, b] = pair
  const names: Pair<string> = [a.name, b.name]
  const ages: Pair<number | null> = [shownAge(a.player, at), shownAge(b.player, at)]

  function words(player: Player): ReactNode {
    return (
      <td className="w-1/3 py-2 text-center text-sm">
        <FormattedMessage id={`position.${player.position}`} />
      </td>
    )
  }
  function country(player: Player): ReactNode {
    return (
      <td className="w-1/3 py-2 text-center text-sm">
        {player.country === undefined ? (
          unknownValue
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Flag code={player.country} />
            {intl.formatDisplayName(player.country, { type: 'region' }) ?? player.country}
          </span>
        )}
      </td>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6" data-testid="comparison">
      <SkillsTable pair={pair} groups={groups} />
      <Table caption={<FormattedMessage id="compare.record" />} names={names}>
        <tbody>
          {(['games', 'won', 'goals', 'assists', 'sessions'] as const).map((key) => (
            <Row
              key={key}
              values={[a.record?.[key] ?? null, b.record?.[key] ?? null]}
              label={<FormattedMessage id={`compare.record.${key}`} />}
            />
          ))}
        </tbody>
      </Table>
      <Table caption={<FormattedMessage id="compare.about" />} names={names}>
        <tbody>
          <tr className="border-t border-border">
            {words(a.player)}
            <th scope="row" className="text-center text-sm font-normal">
              <FormattedMessage id="lens.position" />
            </th>
            {words(b.player)}
          </tr>
          <tr className="border-t border-border">
            {country(a.player)}
            <th scope="row" className="text-center text-sm font-normal">
              <FormattedMessage id="lens.country" />
            </th>
            {country(b.player)}
          </tr>
          {/* Nobody is ahead by being older. */}
          <tr className="border-t border-border">
            <td className="py-2 text-center text-sm">{ages[0] ?? unknownValue}</td>
            <th scope="row" className="text-center text-sm font-normal">
              <FormattedMessage id="lens.age" />
            </th>
            <td className="py-2 text-center text-sm">{ages[1] ?? unknownValue}</td>
          </tr>
        </tbody>
      </Table>
    </div>
  )
}
