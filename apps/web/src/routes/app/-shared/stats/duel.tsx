import {
  bondOf,
  displayName,
  fieldGroups,
  groupValue,
  headToHead,
  knowEachOther,
  recordRate,
  resultPoints,
  type AttributeGroup,
  type Bonds,
  type GroupStats,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Card, StageCard } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, unknownValue, versus } from '@/lib/punctuation'
import { type CardOrigin } from './highlight-card'
import { metrics, qualifies, type MetricId } from './metrics'
import { PosterShare, posterFace } from './poster-share'
import { useMetricFormat } from './metric-format'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { ResultRecord } from '../result-disc'
import { AboutTable, SkillsTable, type Contender } from '../compare/comparison'
import { FocusControl, defaultFocus, type CompareFocus } from '../compare/focus'
import { Radar, seriesStyle } from '../compare/radar'

/*
 * Mano a mano: two players side by side over the period: the same numbers
 * the table has, who is ahead in each, and what happened when they met. It
 * settles the argument, so it counts: ahead in more statistics wins the card.
 * Beside the numbers, for the group's people, their attributes as they stand
 * today and who they are. One view for the statistics' tab, the page and the
 * player's panel, so there is one way to hold two players up to each other.
 */

/** What is compared, in the order it is read. */
const compared: readonly MetricId[] = [
  'games',
  'pointsRate',
  'goals',
  'goalsPerGame',
  'assists',
  'contributions',
  'minutes',
  'minutesPerContribution',
  'goalDifference',
  'crowns',
  'bestRun',
  'hatTricks',
]

type Lead = 'left' | 'right' | 'none'

type Line = {
  id: MetricId
  label: string
  left: number | null
  right: number | null
  leftText: string
  rightText: string
  lead: Lead
  /** Both out of the larger one, when a bar can say it: nothing negative. */
  bars: readonly [number, number] | undefined
}

function Picker({
  side,
  value,
  other,
  options,
  onChange,
}: {
  side: 'a' | 'b'
  value: PlayerId | undefined
  other: PlayerId | undefined
  options: readonly { id: PlayerId; name: string; player: Player }[]
  onChange: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  return (
    <Combobox
      label={intl.formatMessage({ id: side === 'a' ? 'compare.first' : 'compare.second' })}
      placeholder={intl.formatMessage({ id: 'compare.choose' })}
      value={value}
      data-testid={`duel-${side}`}
      options={options
        .filter((option) => option.id !== other)
        .map((option) => ({
          value: option.id,
          label: option.name,
          media: <PlayerAvatar player={option.player} size="sm" zoomable={false} />,
        }))}
      onValueChange={onChange}
    />
  )
}

export function Duel({
  stats,
  players,
  minGames,
  a,
  b,
  onChange,
  origin,
  skills,
  bonds,
  pickers,
  extra,
  skillsFirst = false,
  scope,
  focus = defaultFocus,
  onFocusChange,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  /** The sample a rate needs: the default one, as the duel offers no filter of its own. */
  minGames: number
  a: PlayerId | undefined
  b: PlayerId | undefined
  onChange: (next: { a: PlayerId | undefined; b: PlayerId | undefined }) => void
  origin: CardOrigin
  /** The group's attributes, by player; left out for who may not see them (an outsider). */
  skills: ReadonlyMap<PlayerId, Contender> | undefined
  /** Who knows whom: only for who may see the group's ties. */
  bonds?: Bonds
  /** In place of the two pickers, e.g. one side only, beside the player it is about. */
  pickers?: ReactNode
  /** Under what is between them, e.g. trading the two between the session's teams. */
  extra?: ReactNode
  /** Attributes before the numbers: when it is about building teams, not the period. */
  skillsFirst?: boolean
  /** What the numbers cover, said above them where no filter says it. */
  scope?: string
  /** Attributes, statistics or both. Without attributes to see, statistics only. */
  focus?: CompareFocus
  onFocusChange?: (focus: CompareFocus) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formatValue = useMetricFormat()
  /* Whoever played in the period, and the group's people who did not: their attributes still compare. */
  const options = useMemo(
    () =>
      [...new Set([...stats.players.keys(), ...(skills?.keys() ?? [])])]
        .flatMap((id) => {
          const player = players.get(id)
          return player ? [{ id, name: displayName(player), player }] : []
        })
        .sort((x, y) => x.name.localeCompare(y.name, intl.locale)),
    [stats.players, skills, players, intl.locale],
  )
  const leftPlayer = a === undefined ? undefined : players.get(a)
  const rightPlayer = b === undefined ? undefined : players.get(b)
  const left = a === undefined ? undefined : stats.players.get(a)
  const right = b === undefined ? undefined : stats.players.get(b)
  const between = useMemo(
    () => (a === undefined || b === undefined ? undefined : headToHead(stats, a, b)),
    [stats, a, b],
  )

  /* Who may not see the group's attributes has only the numbers to compare. */
  const shown: CompareFocus = skills === undefined ? 'estatisticas' : focus
  const showStats = shown !== 'atributos'
  const showSkills = shown !== 'estatisticas'
  const control =
    skills === undefined || onFocusChange === undefined ? null : (
      <FocusControl value={shown} onChange={onFocusChange} />
    )

  const choosers = pickers ?? (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Picker
        side="a"
        value={leftPlayer?.id}
        other={b}
        options={options}
        onChange={(next) => {
          onChange({ a: next, b })
        }}
      />
      <Picker
        side="b"
        value={rightPlayer?.id}
        other={a}
        options={options}
        onChange={(next) => {
          onChange({ a, b: next })
        }}
      />
    </div>
  )
  /* What is compared first, as the way in; then who. */
  const shownPickers = (
    <>
      {control}
      {choosers}
    </>
  )

  if (!leftPlayer || !rightPlayer) {
    return (
      <div className="flex flex-col gap-4" data-testid="stats-duel">
        {shownPickers}
        <EmptyState
          title={intl.formatMessage({
            id: leftPlayer === undefined ? 'stats.duel.empty' : 'compare.pickSecond',
          })}
          description={intl.formatMessage({ id: 'stats.duel.empty.hint' })}
        />
      </div>
    )
  }

  const leftName = displayName(leftPlayer)
  const rightName = displayName(rightPlayer)
  /* Both need a game in the period for the numbers to say anything; attributes do not. */
  const played = left !== undefined && right !== undefined && between !== undefined
  const lines: Line[] = (played ? compared : []).map((id) => {
    const metric = metrics[id]
    const leftValue = left && qualifies(metric, left, minGames) ? metric.value(left) : null
    const rightValue = right && qualifies(metric, right, minGames) ? metric.value(right) : null
    const direction = metric.lowerIsBetter === true ? -1 : 1
    const gap = leftValue === null || rightValue === null ? 0 : direction * (leftValue - rightValue)
    const most = Math.max(leftValue ?? 0, rightValue ?? 0)
    return {
      id,
      label: intl.formatMessage({ id: metric.label }),
      left: leftValue,
      right: rightValue,
      leftText: formatValue(metric, leftValue),
      rightText: formatValue(metric, rightValue),
      lead: gap > 0 ? 'left' : gap < 0 ? 'right' : 'none',
      bars:
        leftValue === null || rightValue === null || leftValue < 0 || rightValue < 0 || most === 0
          ? undefined
          : [(leftValue / most) * 100, (rightValue / most) * 100],
    }
  })
  const leftLeads = lines.filter((line) => line.lead === 'left').length
  const rightLeads = lines.filter((line) => line.lead === 'right').length
  const tally = played
    ? intl.formatMessage({ id: 'stats.highlight.score' }, { won: leftLeads, lost: rightLeads })
    : unknownValue

  const against = between?.against
  const together = between?.together
  const againstText =
    against === undefined
      ? intl.formatMessage({ id: 'stats.duel.neverAgainst' })
      : intl.formatMessage(
          { id: 'stats.duel.against' },
          {
            games: against.games,
            a: leftName,
            b: rightName,
            won: against.won,
            lost: against.lost,
            drawn: against.drawn,
          },
        )
  const togetherText =
    together === undefined ? (
      intl.formatMessage({ id: 'stats.duel.neverTogether' })
    ) : (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>
          {intl.formatMessage({ id: 'stats.highlight.together' }, { count: together.games })}
        </span>
        <ResultRecord record={together} />
        <span>
          {format.percent(
            recordRate({
              games: together.games,
              points: together.won * resultPoints.won + together.drawn,
            }),
          )}
        </span>
      </span>
    )
  const served =
    between === undefined || between.served + between.servedBack === 0
      ? undefined
      : intl.formatMessage(
          { id: 'stats.duel.served' },
          { a: leftName, b: rightName, served: between.served, back: between.servedBack },
        )

  function cell(line: Line, side: 'left' | 'right') {
    const ahead = line.lead === side
    const bar = side === 'left' ? line.bars?.[0] : line.bars?.[1]
    return (
      <td className="w-1/4 py-2 align-middle @xl:w-2/5">
        <span
          className={cn(
            'flex items-center gap-2',
            side === 'left' ? 'flex-row-reverse' : '',
            /* On a phone the number alone: a bar would take the label's room. */
            'justify-center @xl:justify-start',
          )}
        >
          <span
            className={cn(
              'w-14 shrink-0 text-center text-lg tabular-nums',
              ahead ? 'font-bold' : 'text-text-muted',
            )}
          >
            {side === 'left' ? line.leftText : line.rightText}
            {ahead ? (
              <span className="sr-only">
                {space}
                <FormattedMessage id="compare.ahead" />
              </span>
            ) : null}
          </span>
          {bar === undefined ? null : (
            <progress
              aria-hidden="true"
              max={100}
              value={bar}
              className={cn(
                'compare-bar hidden h-2 min-w-0 flex-1 @xl:block',
                side === 'left' && '-scale-x-100',
                ahead ? seriesStyle[side === 'left' ? 0 : 1].bar : 'text-text-muted',
              )}
            />
          )}
        </span>
      </td>
    )
  }

  /** Who they are in the group today, or nobody rated yet: a guest has no attributes. */
  function contender(id: PlayerId, name: string): Contender | undefined {
    const known = skills?.get(id)
    if (known) return known
    const player = players.get(id)
    return player
      ? { player, name, score: null, attributes: {}, record: undefined, membership: undefined }
      : undefined
  }
  const leftSkills = skills === undefined ? undefined : contender(leftPlayer.id, leftName)
  const rightSkills = skills === undefined ? undefined : contender(rightPlayer.id, rightName)
  const pair = leftSkills && rightSkills ? ([leftSkills, rightSkills] as const) : undefined
  const groups: readonly AttributeGroup[] =
    pair?.some((person) => person.player.position === 'goalkeeper') === true
      ? [...fieldGroups, 'goalkeeping']
      : fieldGroups
  const rated = pair?.map((person) =>
    groups.some((group) => groupValue(person.attributes, group) !== null),
  )

  const acquainted =
    bonds === undefined ? undefined : knowEachOther(bondOf(bonds, leftPlayer.id, rightPlayer.id))
  const absent = [
    left === undefined ? leftName : undefined,
    right === undefined ? rightName : undefined,
  ].filter((name) => name !== undefined)

  return (
    <div className="flex flex-col gap-4" data-testid="stats-duel">
      {shownPickers}
      {scope === undefined || !showStats ? null : (
        <p className="text-sm text-text-muted">{scope}</p>
      )}
      {showStats ? (
        <StageCard className="flex flex-col gap-4" data-testid="duel-card">
          <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
            <FormattedMessage id="stats.tab.duel" />
          </p>
          {/* Face to face on every width: the count between them, as on a scoreboard. */}
          <div className="flex items-center gap-3 @xl:gap-6 [&>*]:min-w-0">
            {[leftPlayer, rightPlayer].map((player, index) => {
              const name = index === 0 ? leftName : rightName
              const side = (
                <div
                  key={player.id}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col items-center gap-2 text-center @2xl:flex-row @2xl:gap-4',
                    index === 0 ? '@2xl:text-left' : '@2xl:flex-row-reverse @2xl:text-right',
                  )}
                  data-testid={`duel-side-${index === 0 ? 'a' : 'b'}`}
                >
                  <PlayerAvatar
                    player={player}
                    size="lg"
                    className="border-stage-line @4xl:size-24 @4xl:text-3xl"
                  />
                  <div className="flex min-w-0 flex-col items-center gap-1.5 @2xl:items-start">
                    <h3
                      className={cn(
                        'w-full font-stencil text-2xl leading-none break-words uppercase @xl:text-4xl',
                        index === 1 && '@2xl:text-right',
                      )}
                    >
                      {name}
                    </h3>
                  </div>
                </div>
              )
              return index === 0 ? (
                side
              ) : (
                <div key="score-and-right" className="contents">
                  <p className="shrink-0 text-center font-stencil text-5xl leading-none text-volt tabular-nums @xl:text-7xl">
                    {tally}
                  </p>
                  {side}
                </div>
              )
            })}
          </div>
          <p className="text-sm text-on-stage-muted">
            {played ? (
              <FormattedMessage id="stats.duel.rule" values={{ count: lines.length }} />
            ) : (
              intl.formatList(
                absent.map((name) => intl.formatMessage({ id: 'stats.duel.noGames' }, { name })),
                { type: 'conjunction' },
              )
            )}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
            <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
              {origin.periodLabel}
            </span>
            {played ? (
              <PosterShare
                testId="duel-share"
                fileName="mano-a-mano"
                text={intl.formatMessage(
                  { id: 'stats.duel.shareText' },
                  {
                    a: leftName,
                    b: rightName,
                    score: tally,
                    group: origin.groupName,
                    period: origin.periodLabel,
                  },
                )}
                url={origin.url}
                poster={() => ({
                  kind: 'duel',
                  group: origin.groupName,
                  period: origin.periodLabel,
                  app: intl.formatMessage({ id: 'app.name' }),
                  title: intl.formatMessage({ id: 'stats.tab.duel' }),
                  left: leftName,
                  right: rightName,
                  leftFace: posterFace(leftPlayer),
                  rightFace: posterFace(rightPlayer),
                  score: tally,
                  rows: lines.map((line) => ({
                    label: line.label,
                    left: line.leftText,
                    right: line.rightText,
                    lead: line.lead,
                  })),
                  detail: againstText,
                })}
              />
            ) : null}
          </div>
        </StageCard>
      ) : null}

      {/*
       * Wide: the numbers on the left, what is between them and their
       * attributes beside. Narrower: one under the other, numbers first, or
       * attributes first where it is about building teams.
       */}
      <div className="grid grid-cols-1 items-start gap-4 @5xl:grid-cols-5">
        {played && showStats ? (
          <Card className={cn('@5xl:col-span-3', skillsFirst && 'order-last @5xl:order-none')}>
            <table className="w-full table-fixed">
              <caption className="sr-only">
                <FormattedMessage id="stats.duel.caption" values={{ a: leftName, b: rightName }} />
              </caption>
              <thead>
                <tr className="text-sm">
                  <th scope="col" className="w-1/4 pb-2 font-semibold @xl:w-2/5">
                    <HeadName player={leftPlayer} name={leftName} side="left" />
                  </th>
                  <th scope="col" className="pb-2">
                    <span className="sr-only">
                      <FormattedMessage id="stats.duel.statistic" />
                    </span>
                    <span aria-hidden="true" className="text-text-muted">
                      {versus}
                    </span>
                  </th>
                  <th scope="col" className="w-1/4 pb-2 font-semibold @xl:w-2/5">
                    <HeadName player={rightPlayer} name={rightName} side="right" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr
                    key={line.id}
                    className="border-t border-border"
                    data-testid={`duel-${line.id}`}
                  >
                    {cell(line, 'left')}
                    <th
                      scope="row"
                      className="px-1 py-2 text-center text-sm font-normal text-text-muted"
                    >
                      {line.label}
                    </th>
                    {cell(line, 'right')}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-sm text-text-muted">
              <FormattedMessage
                id="stats.duel.hint"
                values={{ count: minGames, dash: unknownValue }}
              />
            </p>
          </Card>
        ) : null}
        <div
          className={cn(
            'flex min-w-0 flex-col gap-4',
            played && showStats ? '@5xl:col-span-2' : '@5xl:col-span-5',
          )}
        >
          {(played && showStats) || acquainted !== undefined ? (
            <Card className="flex flex-col gap-4" data-testid="duel-between">
              {acquainted === undefined ? null : (
                <p className="font-semibold" data-testid="duel-acquainted">
                  <FormattedMessage id={acquainted ? 'stats.duel.know' : 'stats.duel.dontKnow'} />
                </p>
              )}
              {played && showStats ? (
                <>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold">
                      <FormattedMessage id="stats.duel.againstTitle" />
                    </h3>
                    <p className="text-sm text-text-muted">{againstText}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold">
                      <FormattedMessage id="stats.duel.togetherTitle" />
                    </h3>
                    <div className="text-sm text-text-muted">{togetherText}</div>
                    {served === undefined ? null : (
                      <p className="text-sm text-text-muted">{served}</p>
                    )}
                  </div>
                </>
              ) : null}
            </Card>
          ) : null}
          {extra}
          {pair === undefined || rated === undefined || !showSkills ? null : (
            <Card className="@container flex min-w-0 flex-col gap-3" data-testid="duel-skills">
              {/* As they stand today, whatever the period above says. */}
              <h3 className="flex items-center gap-2 font-semibold">
                <FormattedMessage id="compare.skills" />
                <Badge>
                  <FormattedMessage id="compare.today" />
                </Badge>
                <span className="sr-only">
                  <FormattedMessage id="compare.today.hint" />
                </span>
              </h3>
              {rated.some(Boolean) ? <Legend pair={pair} /> : null}
              {rated.some(Boolean) ? (
                /* Side by side where the card is wide (a tablet), stacked in the column. */
                <div className="grid grid-cols-1 items-start gap-4 @2xl:grid-cols-2">
                  <div className="mx-auto w-full max-w-sm">
                    <Radar
                      axes={groups.map((id) => intl.formatMessage({ id: `attribute.short.${id}` }))}
                      titles={groups.map((id) =>
                        intl.formatMessage({ id: `attribute.group.${id}` }),
                      )}
                      names={pair.map((person) => person.name)}
                      series={pair.map((person) =>
                        groups.map((id) => groupValue(person.attributes, id)),
                      )}
                    />
                  </div>
                  <SkillsTable pair={pair} groups={groups} captionHidden />
                </div>
              ) : null}
              <AboutTable pair={pair} />
              {pair.map((person, index) =>
                rated[index] === true ? null : (
                  <p key={person.player.id} className="text-sm text-text-muted">
                    <FormattedMessage id="stats.duel.skills.none" values={{ name: person.name }} />
                  </p>
                ),
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * The radar's key, over the two columns of the table under it: each side's
 * face, name and line, the left one on the left.
 */
function Legend({ pair }: { pair: readonly [Contender, Contender] }) {
  const intl = useIntl()
  return (
    <ul
      aria-label={intl.formatMessage({ id: 'compare.legend' })}
      className="grid grid-cols-2 gap-3"
      data-testid="duel-legend"
    >
      {pair.map((person, index) => (
        <li
          key={person.player.id}
          className={cn('flex min-w-0 items-center gap-2', index === 1 && 'flex-row-reverse')}
        >
          <PlayerAvatar player={person.player} size="sm" zoomable={false} />
          <span
            className={cn('flex min-w-0 flex-col gap-1', index === 1 ? 'items-end' : 'items-start')}
          >
            <span className="max-w-full truncate text-sm font-semibold">{person.name}</span>
            <span
              aria-hidden="true"
              className={cn('block w-10 border-t-4', seriesStyle[index]?.swatch)}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * A side's name over its column, with its face, both opening the player. The
 * face sits on the outside, so the two names meet in the middle as the bars do.
 * In a narrow card only the face shows; the name stays for screen readers.
 */
function HeadName({
  player,
  name,
  side,
}: {
  player: Player | undefined
  name: string
  side: 'left' | 'right'
}) {
  const content = (
    <>
      {player === undefined ? null : <PlayerAvatar player={player} size="sm" zoomable={false} />}
      <span className="sr-only min-w-0 truncate @md:not-sr-only">{name}</span>
    </>
  )
  const className = cn(
    'flex min-h-11 min-w-0 items-center gap-2 rounded-lg',
    side === 'left' ? 'flex-row justify-end' : 'flex-row-reverse justify-end',
  )
  return player === undefined ? (
    <span className={className}>{content}</span>
  ) : (
    <PlayerLink
      playerId={player.id}
      tab="estatisticas"
      className={cn(
        className,
        'hover:underline focus-visible:outline-2 focus-visible:outline-action',
      )}
    >
      {content}
    </PlayerLink>
  )
}
