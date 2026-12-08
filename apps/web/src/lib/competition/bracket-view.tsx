import {
  extraTimeOf,
  ownResult,
  type BracketStage,
  type CompetitionTeam,
  type KnockoutTie,
  type Match,
  type MatchEvent,
  type MatchId,
  type PlannedTie,
  type TeamId,
  type TiePart,
} from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StripArrows } from '@/components/ui/strip-arrows'
import { cn } from '@/lib/cn'
import { dot, scoreText, space, withKicks } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'
import { type BracketFlow } from './bracket-flow'

const noEvents: readonly MatchEvent[] = []

function TeamLine({
  team,
  slot,
  source,
  won,
  goals,
  kicks,
  zoomable,
}: {
  /** Off when the tie around is one tap target. */
  zoomable: boolean
  team: CompetitionTeam | undefined
  /** `null`: nobody; `undefined`: not known yet. */
  slot: TeamId | null | undefined
  /** Where the team comes from, while it is not known: "1º do Grupo A". */
  source: string | undefined
  won: boolean
  goals: number | undefined
  /** The shoot-out's kicks scored, beside the goals: "2 (4)". */
  kicks: number | undefined
}) {
  const teamName = useTeamName()
  return (
    <div className={cn('flex min-h-10 items-center gap-2', won && 'font-semibold')}>
      {team ? (
        <>
          <TeamMark team={team} name={teamName(team)} size="sm" zoomable={zoomable} />
          <span className="min-w-0 flex-1 truncate">{teamName(team)}</span>
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate text-text-muted">
          {slot === null ? (
            <FormattedMessage id="bracket.nobody" />
          ) : (
            (source ?? <FormattedMessage id="bracket.tbd" />)
          )}
        </span>
      )}
      {goals === undefined ? null : (
        <span className="font-display text-2xl tabular-nums">
          {kicks === undefined ? goals : withKicks(goals, kicks)}
        </span>
      )}
      {won ? (
        <span className="sr-only">
          {space}
          <FormattedMessage id="bracket.advances" />
        </span>
      ) : null}
    </div>
  )
}

/**
 * Each leg from the better seed's side, then how a level tie was settled when
 * the team lines cannot say it.
 */
function LegScores({
  tie,
  events,
  stage,
}: {
  tie: KnockoutTie
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  stage: BracketStage
}) {
  const legs =
    tie.rule.legs === 1
      ? []
      : tie.legs.flatMap((leg, index) => {
          if (!leg) return []
          const result = ownResult(leg, events.get(leg.id) ?? noEvents, stage.walkover)
          if (!result) return []
          const homeSide = leg.homeTeamId === tie.home
          const score = homeSide ? result : { home: result.away, away: result.home }
          return [
            {
              key: `leg-${String(index)}`,
              part: (
                <FormattedMessage
                  id={index === 0 ? 'bracket.leg.first' : 'bracket.leg.second'}
                  values={{ score: scoreText(score) }}
                />
              ),
            },
          ]
        })
  const last = tie.legs.at(-1)
  const extra = last !== undefined && extraTimeOf(events.get(last.id) ?? noEvents) !== undefined
  const decided = decidedPart(tie)
  const parts = [
    ...legs,
    ...(extra ? [{ key: 'extra', part: <FormattedMessage id="result.note.extraTime" /> }] : []),
    ...(decided ? [{ key: 'decided', part: decided }] : []),
  ]
  if (parts.length === 0) return null
  return (
    <p className="text-xs text-text-muted" data-testid="tie-note">
      {parts.map(({ key, part }, position) => (
        <span key={key}>
          {position > 0 ? dot : null}
          {part}
        </span>
      ))}
    </p>
  )
}

/** A level tie's settling, unless the team lines carry it as "2 (4)". */
function decidedPart(tie: KnockoutTie) {
  const { decided } = tie
  if (decided === undefined) return null
  switch (decided.by) {
    case 'shootout':
      return decided.score === null ? <FormattedMessage id="deciderFields.by.penalties" /> : null
    case 'penalties':
      return <FormattedMessage id="deciderFields.by.penalties" />
    case 'lots':
      return <FormattedMessage id="bracket.decided.lots" />
    case 'betterPlaced':
      return <FormattedMessage id="bracket.decided.betterPlaced" />
  }
}

export type BracketPart = TiePart

/** How a column's ties reach the next one: two into one, one into one, or not at all. */
type Join = 'pair' | 'straight' | 'none'

function joinOf(count: number, next: number | undefined): Join {
  if (next === undefined || next === 0) return 'none'
  if (next === count) return 'straight'
  return next === Math.ceil(count / 2) ? 'pair' : 'none'
}

/*
 * The lines between rounds, drawn from the middle of each tie: every row of a
 * column has the same height (`auto-rows-fr`) and every column the same height,
 * so a tie of the next round sits exactly between the two that feed it. Half
 * the gap between columns (`gap-8`) is the elbow, half the way in.
 */
const line = 'pointer-events-none absolute left-full border-text-muted'
const head = 'pointer-events-none absolute left-full ml-6 size-3 -translate-y-1/2 text-text-muted'

function Connector({ join, index, count }: { join: Join; index: number; count: number }) {
  if (join === 'none') return null
  const alone = join === 'straight' || (index % 2 === 0 && index === count - 1)
  if (alone) {
    return (
      <span aria-hidden="true">
        <span className={cn(line, 'top-1/2 w-8 border-t-2')} />
        <ChevronRight className={cn(head, 'top-1/2')} />
      </span>
    )
  }
  if (index % 2 === 0) {
    return (
      <span aria-hidden="true">
        <span className={cn(line, 'top-1/2 h-full w-4 rounded-tr-lg border-t-2 border-r-2')} />
        <span className={cn(line, 'top-full ml-4 w-4 border-t-2')} />
        <ChevronRight className={cn(head, 'top-full')} />
      </span>
    )
  }
  return <span aria-hidden="true" className={cn(line, 'top-1/2 w-4 border-t-2')} />
}

/**
 * A list of rounds, read the same by a screen reader, drawn with lines from
 * each tie to the one its winner plays next, and words for where its winner
 * and loser go. It scrolls sideways in its box, in the direction of play.
 */
export function BracketView({
  stage,
  part = 'knockout',
  label,
  rounds,
  bracket,
  teams,
  events,
  flow,
  onward,
  onOpenGame,
  gameLink,
}: {
  stage: BracketStage
  part?: BracketPart
  label?: string
  /** The ties as the format draws them, round by round (`bracketPlanOf`). */
  rounds: readonly (readonly PlannedTie[])[]
  /** The ties as they stand; empty while the teams are not known. */
  bracket: readonly (readonly KnockoutTie[])[]
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  flow: BracketFlow
  /** Where the winner of the part's last tie goes: a later stage, or the title. */
  onward: string | undefined
  /** For an organizer: open the next game of a tie. */
  onOpenGame?: (match: Match) => void
  /**
   * Where there is no sheet to open: wraps a tie in a link to its next game's
   * page, so the whole tie is one tap target.
   */
  gameLink?: ((match: Match, className: string, content: ReactNode) => ReactNode) | undefined
}) {
  const intl = useIntl()
  const thirds = rounds.flatMap((ties) => ties.filter((tie) => tie.third))

  function card(planned: PlannedTie): ReactNode {
    const tie = bracket[planned.round - 1]?.find(
      (row) => row.index === planned.index && row.third === planned.third,
    )
    const [homeSource, awaySource] = planned.sides
    const next =
      tie?.legs.find(
        (leg) => leg && !ownResult(leg, events.get(leg.id) ?? noEvents, stage.walkover),
      ) ?? tie?.legs.at(-1)
    const ahead = [
      planned.next.winner
        ? intl.formatMessage({ id: 'bracket.next.winner' }, { tie: flow.tie(planned.next.winner) })
        : planned.third
          ? undefined
          : onward,
      planned.next.loser
        ? intl.formatMessage({ id: 'bracket.next.loser' }, { tie: flow.tie(planned.next.loser) })
        : undefined,
    ].filter((text) => text !== undefined)
    /* The tie is a link or a button below whenever it opens its next game. */
    const pressable = next !== undefined && (onOpenGame !== undefined || gameLink !== undefined)
    const body = (
      <>
        <span className="sr-only">
          {flow.tie(planned)}
          {dot}
        </span>
        <TeamLine
          team={tie?.home ? teams.get(tie.home) : undefined}
          slot={tie ? tie.home : homeSource.kind === 'bye' ? null : undefined}
          source={flow.side(homeSource)}
          won={tie?.winner !== undefined && tie.winner === tie.home}
          goals={tie?.aggregate?.home}
          kicks={tie?.decided?.score?.home}
          zoomable={!pressable}
        />
        <TeamLine
          team={tie?.away ? teams.get(tie.away) : undefined}
          slot={tie ? tie.away : awaySource.kind === 'bye' ? null : undefined}
          source={flow.side(awaySource)}
          won={tie?.winner !== undefined && tie.winner === tie.away}
          goals={tie?.aggregate?.away}
          kicks={tie?.decided?.score?.away}
          zoomable={!pressable}
        />
        {tie ? <LegScores tie={tie} events={events} stage={stage} /> : null}
        {ahead.length === 0 ? null : (
          <span className="mt-1 flex flex-col border-t border-border pt-1 text-xs text-text-muted">
            {ahead.map((text) => (
              <span key={text} className="truncate">
                {text}
              </span>
            ))}
          </span>
        )}
      </>
    )
    const boxed = 'block w-full rounded-2xl border border-border bg-surface p-3 text-left'
    if (onOpenGame === undefined && gameLink && next) {
      return gameLink(next, cn(boxed, 'hover:bg-surface-muted'), body)
    }
    if (onOpenGame && next) {
      return (
        <button
          type="button"
          onClick={() => {
            onOpenGame(next)
          }}
          className={cn(boxed, 'hover:bg-surface-muted')}
        >
          {body}
        </button>
      )
    }
    return <div className={boxed}>{body}</div>
  }

  function keyOf(tie: PlannedTie): string {
    return `${part === 'knockout' ? '' : `${part}-`}${String(tie.round)}-${String(tie.index)}`
  }

  return (
    <div
      role="region"
      aria-label={label ?? stage.name}
      tabIndex={0}
      className="scroll-thin flex snap-x overflow-x-auto pb-2"
      data-testid={part === 'knockout' ? 'bracket' : `bracket-${part}`}
    >
      <div className="flex w-max flex-col gap-4">
        <div className="flex gap-8">
          {rounds.map((ties, column) => {
            const regular = ties.filter((tie) => !tie.third)
            const first = regular[0]
            const join = joinOf(
              regular.length,
              rounds[column + 1]?.filter((tie) => !tie.third).length,
            )
            return (
              <section
                key={first ? keyOf(first) : column}
                className="flex w-64 shrink-0 snap-start flex-col gap-2"
              >
                <h3 className="truncate text-sm font-semibold tracking-wide text-text-muted uppercase">
                  {first ? flow.round(first) : null}
                </h3>
                <ul className="grid flex-1 auto-rows-fr">
                  {regular.map((tie, index) => (
                    <li
                      key={keyOf(tie)}
                      data-testid={`tie-${keyOf(tie)}`}
                      className="relative flex flex-col justify-center py-1.5"
                    >
                      {card(tie)}
                      <Connector join={join} index={index} count={regular.length} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
        {thirds.length === 0 ? null : (
          /* Under the final: the same columns, so it stays under its round. */
          <div className="flex gap-8">
            {rounds.map((ties, column) => {
              const third = ties.find((tie) => tie.third)
              return third === undefined ? (
                <span key={column} aria-hidden="true" className="w-64 shrink-0" />
              ) : (
                <section key={keyOf(third)} className="flex w-64 shrink-0 flex-col gap-2">
                  <h3 className="truncate text-sm font-semibold tracking-wide text-text-muted uppercase">
                    {flow.round(third)}
                  </h3>
                  <div data-testid={`tie-${keyOf(third)}`}>{card(third)}</div>
                </section>
              )
            })}
          </div>
        )}
      </div>
      <StripArrows />
    </div>
  )
}
