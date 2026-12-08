import {
  planOf,
  type AbandonDecision,
  type CompetitionId,
  type CompetitionTeam,
  type GameOutcome,
  type KnockoutTie,
  type Match,
  type MatchEvent,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { gameResultOf, ResultNote } from '@/lib/match-result'
import { dot, scoreText, space, versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

function Side({
  team,
  align,
  zoomable,
}: {
  team: CompetitionTeam | undefined
  align: 'start' | 'end'
  /** Off when the card around is one tap target. */
  zoomable: boolean
}) {
  const teamName = useTeamName()
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-2',
        align === 'end' && 'flex-row-reverse text-right',
      )}
    >
      {team ? (
        <>
          <TeamMark team={team} name={teamName(team)} size="sm" zoomable={zoomable} />
          <span className="truncate font-semibold">{teamName(team)}</span>
        </>
      ) : (
        <span className="truncate text-text-muted">
          <FormattedMessage id="bracket.tbd" />
        </span>
      )}
    </span>
  )
}

export function FixtureRow({
  match,
  home,
  away,
  outcome,
  abandoned,
  courtName,
  conflicts,
  onOpen,
  page,
  events,
  tie,
  menu,
}: {
  /**
   * Sits inside the card, in its top right corner, as a sibling over the
   * link: the rest of the card still opens the game.
   */
  menu?: ReactNode
  match: Match
  home: CompetitionTeam | undefined
  away: CompetitionTeam | undefined
  outcome: GameOutcome
  /** The decision standing on a game that stopped before its end. */
  abandoned?: AbandonDecision | undefined
  courtName: string | undefined
  /**
   * What opens the game's schedule conflicts: under the card, apart from it,
   * since the card itself opens the game.
   */
  conflicts?: ReactNode
  /** For an organizer: open the game's sheet. */
  onOpen?: () => void
  /** The game's own page, where it leads when it opens no sheet: its championship. */
  page?: { competitionId: CompetitionId } | undefined
  /** The game's log, for how a level result was settled. */
  events: readonly MatchEvent[]
  /** The knockout tie this game is the last leg of. */
  tie?: KnockoutTie | undefined
}) {
  const format = useFormat()
  const teamName = useTeamName()
  const plan = planOf(match)
  const result = outcome === 'annulled' ? undefined : outcome
  /* The card is a link or a button whenever it opens something: no zoom inside it. */
  const pressable = onOpen !== undefined || page !== undefined
  const when =
    plan.postponed !== null ? (
      <FormattedMessage id="game.postponed" values={{ reason: plan.postponed }} />
    ) : match.scheduledAt ? (
      <>
        {format.shortDay(match.scheduledAt)}
        {dot}
        {format.time(match.scheduledAt)}
      </>
    ) : (
      <FormattedMessage id="game.noDate" />
    )
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs text-text-muted">
        <span className={cn(plan.postponed !== null && 'font-semibold text-warning')}>{when}</span>
        {courtName ? (
          <span className="truncate">
            {dot}
            {courtName}
          </span>
        ) : null}
        <span className="ml-auto flex gap-1">
          {match.status === 'live' ? (
            <Badge tone="positive">
              <FormattedMessage id="competition.match.live" />
            </Badge>
          ) : null}
          {result?.absent ? (
            <Badge tone="warning">
              <FormattedMessage id="game.walkover" />
            </Badge>
          ) : null}
          {outcome === 'annulled' ? (
            <Badge>
              <FormattedMessage id="game.annulled" />
            </Badge>
          ) : null}
          {abandoned ? (
            <Badge tone={abandoned === 'pending' ? 'warning' : 'neutral'}>
              <FormattedMessage id="game.abandoned.short" />
            </Badge>
          ) : null}
          {match.status === 'discarded' ? (
            <Badge>
              <FormattedMessage id="game.discarded" />
            </Badge>
          ) : null}
        </span>
      </span>
      <span className="flex items-center gap-3">
        <Side team={home} align="start" zoomable={!pressable} />
        <span className="shrink-0 font-display text-3xl leading-none tabular-nums">
          {result ? scoreText(result) : versus}
        </span>
        <Side team={away} align="end" zoomable={!pressable} />
      </span>
      {result && !result.absent && home && away ? (
        <ResultNote
          result={gameResultOf(match, events, tie)}
          names={{ home: teamName(home), away: teamName(away) }}
          tie={tie}
          className="self-center"
        />
      ) : null}
    </>
  )
  const className = cn(
    'flex w-full min-w-0 flex-col gap-1.5 rounded-2xl border border-border p-3 text-left',
    /* The menu's corner is kept clear: nothing of the card runs under it. */
    menu !== undefined && 'min-h-16 pr-15',
    match.status === 'discarded' && 'opacity-60',
    conflicts !== undefined && 'rounded-b-none',
  )
  const card = cardOf()
  return menu === undefined && conflicts === undefined ? (
    card
  ) : (
    <div className="relative w-full min-w-0">
      {card}
      {conflicts}
      {menu === undefined ? null : <div className="absolute top-2 right-2">{menu}</div>}
    </div>
  )

  function cardOf(): ReactNode {
    if (onOpen === undefined && page !== undefined) {
      return (
        <Link
          to="/app/campeonatos/$competitionId/jogos/$matchId"
          params={{ competitionId: page.competitionId, matchId: match.id }}
          data-testid={`game-${match.id}`}
          className={cn(className, 'hover:bg-surface-muted')}
        >
          <span className="sr-only">
            <FormattedMessage id="game.open" />
            {space}
          </span>
          {body}
        </Link>
      )
    }
    return onOpen ? (
      <button
        type="button"
        data-testid={`game-${match.id}`}
        onClick={onOpen}
        className={cn(className, 'hover:bg-surface-muted')}
      >
        <span className="sr-only">
          <FormattedMessage id="game.open" />
          {space}
        </span>
        {body}
      </button>
    ) : (
      <div className={className} data-testid={`game-${match.id}`}>
        {body}
      </div>
    )
  }
}
