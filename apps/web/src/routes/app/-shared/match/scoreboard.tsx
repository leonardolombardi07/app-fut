import { type KnockoutTie, type Match, type MatchEvent, type TeamSheet } from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { gameResultOf, ResultNote } from '@/lib/match-result'
import { minuteText, scoreText } from '@/lib/punctuation'
import { nameOf, type Squad } from '../use-squad'
import { PlayerLink } from '../player-peek'
import { LookIcon, lookLabel } from './event-look'
import { marksBySide, type PlayerMarks } from './marks'
import { ShootoutSummary } from './deciders/shootout-summary'
import { useTeamName } from '@/lib/team-label'

type Align = 'end' | 'start'

/**
 * Wraps a side's badge and name: a link to its team's page where it has one
 * (a pelada's team of the day, a championship's team), else plain text.
 */
export type TeamWrap = (team: TeamSheet, content: ReactNode, className: string) => ReactNode

function plain(_team: TeamSheet, content: ReactNode, className: string): ReactNode {
  return <span className={className}>{content}</span>
}

/**
 * The match at a glance: both teams facing the score, and under each team who
 * scored, put one in their own net, was booked or stood out. Who came on and
 * off is left to the lineups and the timeline, where it reads as a change.
 */
export function Scoreboard({
  match,
  events,
  home,
  away,
  squad,
  wrap = plain,
  score,
  status,
  tie,
}: {
  match: Match
  events: readonly MatchEvent[]
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  wrap?: TeamWrap
  /** In place of the score its lines add up to, such as a W.O. or an award. */
  score?: ReactNode
  /** Said under the score, such as a game ahead's time. */
  status?: ReactNode
  /** The knockout tie this game is the last leg of: its decider is read against the aggregate. */
  tie?: KnockoutTie | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const marks = marksBySide(match, events)
  const result = gameResultOf(match, events, tie)
  return (
    <section
      aria-label={intl.formatMessage({ id: 'match.score' })}
      className="@container rounded-2xl border border-border px-3 py-4 md:px-6 md:py-5"
      data-testid="scoreboard"
    >
      {/* Both sides lean on the score, so the eye reads one line across. */}
      <div className="mx-auto flex max-w-3xl items-start gap-2 @lg:gap-6">
        <Side team={home} marks={marks.home} squad={squad} wrap={wrap} align="end" />
        <div className="flex shrink-0 flex-col items-center gap-1 pt-1">
          <span
            className="font-display text-5xl leading-none tabular-nums @lg:text-6xl"
            data-testid="match-score"
          >
            {score ?? scoreText(result.score)}
          </span>
          {score === undefined ? (
            <ResultNote
              result={result}
              names={{ home: teamName(home), away: teamName(away) }}
              tie={tie}
              className="text-center text-sm"
            />
          ) : null}
          {match.status === 'live' ? (
            <span className="text-sm font-semibold text-positive">
              <FormattedMessage id="matches.live" />
            </span>
          ) : null}
          {status === undefined ? null : (
            <span className="text-center text-sm text-text-muted">{status}</span>
          )}
        </div>
        <Side team={away} marks={marks.away} squad={squad} wrap={wrap} align="start" />
      </div>
      {score === undefined ? (
        <div className="mx-auto mt-3 flex max-w-3xl flex-col gap-2">
          <ShootoutSummary result={result} teams={{ home, away }} squad={squad} />
        </div>
      ) : null}
    </section>
  )
}

/** A team's badge and name, then what its players did, all toward the score. */
function Side({
  team,
  marks,
  squad,
  wrap,
  align,
}: {
  team: TeamSheet
  marks: readonly PlayerMarks[]
  squad: Squad
  wrap: TeamWrap
  align: Align
}) {
  const teamName = useTeamName()
  const shown = keyMarks(marks)
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-2',
        align === 'end' ? 'items-end text-right' : 'items-start text-left',
      )}
    >
      {wrap(
        team,
        <>
          <TeamBadge
            colours={team.colours}
            picture={teamPicture(team)}
            name={teamName(team)}
            size="lg"
          />
          <span className="max-w-full truncate font-semibold @lg:text-lg">{teamName(team)}</span>
        </>,
        cn(
          'flex max-w-full min-w-0 flex-col items-center gap-1 p-1 @lg:gap-3',
          align === 'end' ? '@lg:flex-row-reverse' : '@lg:flex-row',
        ),
      )}
      {shown.length === 0 ? null : (
        <ul className="flex max-w-full flex-col gap-1 text-sm" data-testid="side-summary">
          {shown.map(({ playerId, marks: done }) => (
            <li
              key={playerId}
              className={cn(
                'flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5',
                align === 'end' && 'justify-end',
              )}
            >
              <PlayerLink
                playerId={playerId}
                className="min-w-0 font-semibold break-words underline-offset-4 hover:underline"
              >
                {nameOf(squad, playerId)}
              </PlayerLink>
              {done.map((mark) => (
                <MarkChip key={mark.key} mark={mark} />
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MarkChip({ mark }: { mark: PlayerMarks['marks'][number] }) {
  const intl = useIntl()
  return (
    <span className="inline-flex items-center gap-0.5 text-text-muted">
      <LookIcon look={mark.look} size="sm" />
      <span className="sr-only">{lookLabel(intl, mark.look)}</span>
      {mark.minute === undefined ? null : (
        <span className="text-xs tabular-nums">{minuteText(mark.minute)}</span>
      )}
    </span>
  )
}

/** Scorers first, in the order they scored, then everyone else who did something worth a line. */
function keyMarks(marks: readonly PlayerMarks[]): PlayerMarks[] {
  const kept = marks.flatMap((player) => {
    const key = player.marks.filter((mark) => mark.look.type !== 'substitution')
    return key.length === 0 ? [] : [{ ...player, marks: key }]
  })
  function scored(player: PlayerMarks): boolean {
    return player.marks.some((mark) => mark.look.type === 'goal' || mark.look.type === 'ownGoal')
  }
  return [...kept.filter(scored), ...kept.filter((player) => !scored(player))]
}
