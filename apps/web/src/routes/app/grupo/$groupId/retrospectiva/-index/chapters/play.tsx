import {
  type Position,
  type RetrospectiveAttack,
  type RetrospectiveGoal,
  type RetrospectivePosition,
  type RetrospectiveResults,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { BigNumber, Chapter, Facts, Kicker, Lead, Legend, Standing, type Fact } from '../chapter'
import { useMonths } from '../months'
import { type Standings } from '../places'
import { useStandingWords } from '../standing-words'

function useRate(): (value: number) => string {
  const intl = useIntl()
  return (value) => intl.formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function Results({
  results,
  standings,
}: {
  results: RetrospectiveResults
  standings: Standings
}) {
  const intl = useIntl()
  const format = useFormat()
  const words = useStandingWords()
  const { games, won, drawn, lost, rate, bestRun, minutes } = results
  const facts: Fact[] = []
  if (bestRun >= 2) {
    facts.push({
      id: 'run',
      label: intl.formatMessage({ id: 'retrospective.results.run' }),
      value: intl.formatMessage({ id: 'retrospective.results.run.value' }, { count: bestRun }),
      note: words.short(standings('bestRun')),
    })
  }
  if (minutes !== undefined) {
    facts.push({
      id: 'minutes',
      label: intl.formatMessage({ id: 'retrospective.results.minutes' }),
      value: format.duration(minutes),
      note: words.short(standings('minutes')),
    })
  }
  const parts = [
    { id: 'won', count: won, from: 0, fill: 'fill-volt' },
    { id: 'drawn', count: drawn, from: won, fill: 'fill-on-stage' },
    { id: 'lost', count: lost, from: won + drawn, fill: 'fill-stage-line' },
  ] as const
  return (
    <Chapter
      id="results"
      aside={
        <div className="retro-rise retro-rise-late flex flex-col gap-6">
          {/* The words under it say the same three numbers. */}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
            className="retro-grow-across h-10 w-full rounded-lg border border-on-stage-muted @4xl/retro:h-16"
          >
            {parts.map((part) => (
              <rect
                key={part.id}
                x={(part.from / games) * 100}
                y={0}
                width={(part.count / games) * 100}
                height={10}
                className={part.fill}
              />
            ))}
          </svg>
          <ul className="grid grid-cols-3 gap-4">
            {parts.map((part) => (
              <li key={part.id} className="flex min-w-0 flex-col gap-2">
                <span className="font-stencil text-5xl leading-none tabular-nums @3xl/retro:text-7xl">
                  {part.count}
                </span>
                <span className="flex items-center gap-2 font-teletext text-xl leading-none uppercase">
                  <svg aria-hidden="true" viewBox="0 0 10 10" className="size-3 shrink-0">
                    <rect
                      width={10}
                      height={10}
                      className={cn(part.fill, part.id === 'lost' && 'stroke-on-stage-muted')}
                    />
                  </svg>
                  <FormattedMessage
                    id={`retrospective.results.${part.id}`}
                    values={{ count: part.count }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <Kicker>
        <FormattedMessage id="retrospective.results.kicker" />
      </Kicker>
      <BigNumber
        value={intl.formatNumber(games)}
        unit={intl.formatMessage({ id: 'retrospective.results.number' }, { count: games })}
      />
      <Standing lines={[words.long('games', standings('games'))]} />
      <Lead>
        <FormattedMessage id="retrospective.results.lead" values={{ rate: format.percent(rate) }} />
      </Lead>
      <Standing
        lines={[
          words.long('pointsRate', standings('pointsRate')),
          won === 0 ? undefined : words.long('won', standings('won')),
        ]}
      />
      <Facts facts={facts} />
    </Chapter>
  )
}

/** A month's column and its bar, in the chart's own units. */
const chart = { height: 100, step: 10, bar: 6 } as const

function MonthsChart({ attack }: { attack: RetrospectiveAttack }) {
  const intl = useIntl()
  const months = useMonths()
  const tallest = Math.max(1, ...attack.months.map((month) => month.goals + month.assists))
  return (
    <figure className="retro-rise retro-rise-late flex flex-col gap-3">
      <figcaption className="sr-only">
        <FormattedMessage id="retrospective.attack.months" />
      </figcaption>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${String(chart.step * 12)} ${String(chart.height)}`}
        preserveAspectRatio="none"
        className="h-36 w-full border-b-2 border-on-volt @4xl/retro:h-80"
      >
        {attack.months.map((month) => {
          const goals = (month.goals / tallest) * chart.height
          const assists = (month.assists / tallest) * chart.height
          const x = month.month * chart.step + (chart.step - chart.bar) / 2
          return (
            <g key={month.month} className="retro-grow-up">
              <rect
                x={x}
                y={chart.height - goals}
                width={chart.bar}
                height={goals}
                className="fill-on-volt"
              />
              {assists === 0 ? null : (
                <rect
                  x={x}
                  y={chart.height - goals - assists}
                  width={chart.bar}
                  height={assists}
                  vectorEffect="non-scaling-stroke"
                  className="fill-transparent stroke-on-volt stroke-2"
                />
              )}
            </g>
          )
        })}
      </svg>
      <ul className="grid grid-cols-12 text-center font-teletext text-base leading-none uppercase @3xl/retro:text-xl">
        {attack.months.map(({ month, goals, assists }) => (
          <li key={month}>
            <span aria-hidden="true">{months.short(month)}</span>
            <span className="sr-only">
              {intl.formatMessage(
                { id: 'retrospective.attack.months.month' },
                { month: months.long(month), goals, assists },
              )}
            </span>
          </li>
        ))}
      </ul>
      <Legend
        items={[
          { mark: 'bg-on-volt', label: 'retrospective.attack.legend.goals' },
          { mark: 'border-2 border-on-volt', label: 'retrospective.attack.legend.assists' },
        ]}
      />
    </figure>
  )
}

export function Attack({
  attack,
  standings,
}: {
  attack: RetrospectiveAttack
  standings: Standings
}) {
  const intl = useIntl()
  const format = useFormat()
  const rate = useRate()
  const words = useStandingWords()
  const { goals, assists, hatTricks, perGame, minutesPerGoal } = attack
  const served = goals === 0
  /* With every day undated there is nothing to draw. */
  const dated = attack.months.some((month) => month.goals + month.assists > 0)
  const facts: Fact[] = []
  if (perGame !== null && perGame > 0) {
    facts.push({
      id: 'perGame',
      label: intl.formatMessage({ id: 'retrospective.attack.perGame' }),
      value: rate(perGame),
      note: words.short(standings('goalsPerGame')),
    })
  }
  if (minutesPerGoal !== null) {
    facts.push({
      id: 'minutes',
      label: intl.formatMessage({ id: 'retrospective.attack.minutes' }),
      value: format.duration(minutesPerGoal),
      note: words.short(standings('minutesPerGoal')),
    })
  }
  if (hatTricks > 0) {
    facts.push({
      id: 'hatTricks',
      label: intl.formatMessage({ id: 'retrospective.attack.hatTricks' }),
      value: intl.formatMessage(
        { id: 'retrospective.attack.hatTricks.value' },
        { count: hatTricks },
      ),
      note: words.short(standings('hatTricks')),
    })
  }
  return (
    <Chapter id="attack" tone="volt" aside={dated ? <MonthsChart attack={attack} /> : undefined}>
      <Kicker>
        <FormattedMessage id="retrospective.attack.kicker" />
      </Kicker>
      <BigNumber
        value={intl.formatNumber(served ? assists : goals)}
        unit={intl.formatMessage(
          { id: served ? 'retrospective.attack.assists' : 'retrospective.attack.goals' },
          { count: served ? assists : goals },
        )}
      />
      <Standing
        lines={[words.long(served ? 'assists' : 'goals', standings(served ? 'assists' : 'goals'))]}
      />
      <Lead>
        {served ? (
          <FormattedMessage id="retrospective.attack.lead.assists" />
        ) : assists === 0 ? (
          <FormattedMessage id="retrospective.attack.lead.goals" />
        ) : (
          <FormattedMessage id="retrospective.attack.lead.both" values={{ assists }} />
        )}
      </Lead>
      {/* The assists the lead adds to the goals above. */}
      {served || assists === 0 ? null : (
        <Standing lines={[words.long('assists', standings('assists'))]} />
      )}
      <Facts facts={facts} />
    </Chapter>
  )
}

export function InGoal({ goal, standings }: { goal: RetrospectiveGoal; standings: Standings }) {
  const intl = useIntl()
  const rate = useRate()
  const words = useStandingWords()
  const { games, cleanSheets, conceded } = goal
  const clean = cleanSheets > 0
  return (
    <Chapter id="goal" tone="raised">
      <Kicker>
        <FormattedMessage id="retrospective.goal.kicker" />
      </Kicker>
      <BigNumber
        value={intl.formatNumber(clean ? cleanSheets : games)}
        unit={intl.formatMessage(
          { id: clean ? 'retrospective.goal.clean' : 'retrospective.goal.games' },
          { count: clean ? cleanSheets : games },
        )}
      />
      {/* Games in goal are no contest: whoever went most often is no better keeper. */}
      {clean ? <Standing lines={[words.long('cleanSheets', standings('cleanSheets'))]} /> : null}
      <Lead>
        {clean ? (
          <FormattedMessage id="retrospective.goal.lead.clean" values={{ games }} />
        ) : (
          <FormattedMessage id="retrospective.goal.lead.games" />
        )}
      </Lead>
      <Facts
        facts={[
          /* No place for the goals let in: the fewest would go to whoever kept goal least. */
          {
            id: 'conceded',
            label: intl.formatMessage({ id: 'retrospective.goal.conceded' }),
            value: intl.formatNumber(conceded),
          },
          {
            id: 'perGame',
            label: intl.formatMessage({ id: 'retrospective.goal.perGame' }),
            value: rate(conceded / games),
            note: words.short(standings('concededPerGame')),
          },
        ]}
      />
    </Chapter>
  )
}

/** Where each position is drawn, in the team's own frame: across from its left, up from its goal. */
const spots: Record<Position, { x: number; y: number }> = {
  goalkeeper: { x: 50, y: 7 },
  leftBack: { x: 15, y: 26 },
  centreBack: { x: 50, y: 24 },
  rightBack: { x: 85, y: 26 },
  defensiveMidfielder: { x: 50, y: 41 },
  leftMidfielder: { x: 15, y: 52 },
  centralMidfielder: { x: 50, y: 57 },
  rightMidfielder: { x: 85, y: 52 },
  attackingMidfielder: { x: 50, y: 73 },
  leftWinger: { x: 15, y: 80 },
  rightWinger: { x: 85, y: 80 },
  secondStriker: { x: 33, y: 89 },
  striker: { x: 60, y: 91 },
}

const pitchLength = 102

export function Positions({ positions }: { positions: readonly RetrospectivePosition[] }) {
  const intl = useIntl()
  const [main] = positions
  if (main === undefined) return null
  return (
    <Chapter
      id="positions"
      tone="pitch"
      aside={
        <svg
          role="img"
          aria-label={intl.formatMessage({ id: 'retrospective.positions.pitch' })}
          viewBox={`0 0 100 ${String(pitchLength)}`}
          className="retro-rise retro-rise-late mx-auto max-h-64 w-full @4xl/retro:max-h-128"
        >
          <g className="fill-none stroke-pitch-line" strokeWidth={0.6}>
            <rect x={1} y={1} width={98} height={pitchLength - 2} />
            <rect x={24} y={pitchLength - 19} width={52} height={18} />
            <rect x={38} y={pitchLength - 8} width={24} height={7} />
            <path d="M 36 1 A 14 14 0 0 0 64 1" />
          </g>
          {positions.map(({ position, games }) => {
            const { x, y } = spots[position]
            const first = position === main.position
            return (
              <g key={position}>
                <circle
                  cx={x}
                  cy={pitchLength - y}
                  r={4.5 + 3 * (games / main.games)}
                  className={first ? 'fill-volt' : 'fill-stage'}
                />
                <text
                  x={x}
                  y={pitchLength - y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={6}
                  className={cn('font-stencil', first ? 'fill-on-volt' : 'fill-on-stage')}
                >
                  {games}
                </text>
              </g>
            )
          })}
        </svg>
      }
    >
      <Kicker>
        <FormattedMessage id="retrospective.positions.kicker" />
      </Kicker>
      <p className="retro-word retro-word-beside retro-accent retro-zoom font-stencil break-words uppercase">
        <FormattedMessage id={`position.${main.position}`} />
      </p>
      <Lead>
        <FormattedMessage id="retrospective.positions.lead" values={{ count: positions.length }} />
      </Lead>
      <ul className="retro-rise retro-rise-late flex max-w-md flex-col text-base @3xl/retro:text-xl">
        {positions.slice(0, 5).map(({ position, games }) => (
          <li
            key={position}
            className="flex justify-between gap-4 border-b border-pitch-line py-1.5 last:border-b-0"
          >
            <span className="min-w-0 font-semibold">
              <FormattedMessage id={`position.${position}`} />
            </span>
            <span className="shrink-0 tabular-nums">
              <FormattedMessage id="retrospective.positions.games" values={{ count: games }} />
            </span>
          </li>
        ))}
      </ul>
    </Chapter>
  )
}
