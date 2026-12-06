import {
  extraTimeOf,
  ownResult,
  type BracketStage,
  type CompetitionTeam,
  type KnockoutTie,
  type Match,
  type MatchEvent,
  type MatchId,
  type TeamId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { dot, scoreText, space, withKicks } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'

const fromFinal: Record<number, MessageKey> = {
  0: 'bracket.round.final',
  1: 'bracket.round.semi',
  2: 'bracket.round.quarter',
  3: 'bracket.round.sixteen',
}

const noEvents: readonly MatchEvent[] = []

function TeamLine({
  team,
  slot,
  won,
  goals,
  kicks,
}: {
  team: CompetitionTeam | undefined
  /** `null`: nobody; `undefined`: not known yet. */
  slot: TeamId | null | undefined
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
          <TeamBadge
            colours={team.colours}
            picture={teamPicture(team)}
            name={teamName(team)}
            size="sm"
          />
          <span className="min-w-0 flex-1 truncate">{teamName(team)}</span>
        </>
      ) : (
        <span className="min-w-0 flex-1 text-text-muted">
          <FormattedMessage id={slot === null ? 'bracket.nobody' : 'bracket.tbd'} />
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

/** Which part of a stage a bracket is: a knockout, or a part of a double elimination. */
export type BracketPart = 'knockout' | 'upper' | 'lower' | 'final'

function roundName(
  stage: BracketStage,
  part: BracketPart,
  round: number,
  total: number,
  third: boolean,
): MessageKey {
  switch (part) {
    case 'lower':
      return 'bracket.lower.round'
    case 'final':
      return round === 1 ? 'bracket.grandFinal' : 'bracket.grandFinal.reset'
    case 'upper':
      return 'bracket.round.number'
    case 'knockout': {
      if (third) return 'bracket.round.third'
      const playing = Math.min(stage.kind === 'knockout' ? (stage.rounds ?? total) : total, total)
      if (playing < total) return 'bracket.round.playoff'
      return fromFinal[total - round] ?? 'bracket.round.number'
    }
  }
}

/**
 * "Ida 2-1 · Volta 0-0 · pror. · Sorteio": each leg from the better seed's
 * side, then how a level tie was settled when the team lines cannot say it.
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

/**
 * A knockout stage as rounds of ties, each a card. A list, not a drawing with
 * lines: it reads the same to a screen reader, and scrolls sideways in its box.
 */
export function BracketView({
  stage,
  part = 'knockout',
  label,
  bracket,
  teams,
  events,
  entrants,
  onOpenGame,
  gameLink,
}: {
  stage: BracketStage
  part?: BracketPart
  /** The region's name, when it is one part of a stage. */
  label?: string
  bracket: readonly KnockoutTie[][]
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  entrants: number
  /** For an organizer: open the next game of a tie. */
  onOpenGame?: (match: Match) => void
  /**
   * Where there is no sheet to open: wraps a tie in a link to its next game's
   * page, so the whole tie is one tap target.
   */
  gameLink?: ((match: Match, className: string, content: ReactNode) => ReactNode) | undefined
}) {
  let size = 2
  while (size < entrants) size *= 2
  const total = Math.log2(size)
  return (
    <div
      role="region"
      aria-label={label ?? stage.name}
      tabIndex={0}
      className="scroll-thin flex snap-x gap-3 overflow-x-auto pb-2"
      data-testid={part === 'knockout' ? 'bracket' : `bracket-${part}`}
    >
      {bracket.map((ties) => {
        const round = ties[0]?.round ?? 0
        return (
          <section key={round} className="flex w-64 shrink-0 snap-start flex-col gap-3">
            {[false, true].map((third) => {
              const shown = ties.filter((tie) => tie.third === third)
              if (shown.length === 0) return null
              return (
                <div key={String(third)} className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
                    <FormattedMessage
                      id={roundName(stage, part, round, total, third)}
                      values={{ round }}
                    />
                  </h3>
                  <ul className="flex flex-col justify-around gap-2">
                    {shown.map((tie) => {
                      const next =
                        tie.legs.find(
                          (leg) =>
                            leg && !ownResult(leg, events.get(leg.id) ?? noEvents, stage.walkover),
                        ) ?? tie.legs.at(-1)
                      const body = (
                        <>
                          <TeamLine
                            team={tie.home ? teams.get(tie.home) : undefined}
                            slot={tie.home}
                            won={tie.winner !== undefined && tie.winner === tie.home}
                            goals={tie.aggregate?.home}
                            kicks={tie.decided?.score?.home}
                          />
                          <TeamLine
                            team={tie.away ? teams.get(tie.away) : undefined}
                            slot={tie.away}
                            won={tie.winner !== undefined && tie.winner === tie.away}
                            goals={tie.aggregate?.away}
                            kicks={tie.decided?.score?.away}
                          />
                          <LegScores tie={tie} events={events} stage={stage} />
                        </>
                      )
                      const key = `${part === 'knockout' ? '' : `${part}-`}${String(tie.round)}-${String(tie.index)}`
                      return (
                        <li key={key} data-testid={`tie-${key}`}>
                          {onOpenGame === undefined && gameLink && next ? (
                            gameLink(
                              next,
                              'block w-full rounded-2xl border border-border p-3 hover:bg-surface-muted',
                              body,
                            )
                          ) : onOpenGame && next ? (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenGame(next)
                              }}
                              className="w-full rounded-2xl border border-border p-3 text-left hover:bg-surface-muted"
                            >
                              {body}
                            </button>
                          ) : (
                            <div className="rounded-2xl border border-border p-3">{body}</div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
