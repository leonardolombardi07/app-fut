import { scoreOf, type Match, type MatchEvent, type Session, type TeamSheet } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { minuteText, scoreText } from '@/lib/punctuation'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { PlayerLink } from '../../../../-shared/player-peek'
import { TeamLink, type TeamPages } from '../../-shared/team-link'
import { LookIcon, lookLabel } from './event-look'
import { marksBySide, type PlayerMarks } from './marks'

type Align = 'end' | 'start'

/**
 * The match at a glance: both teams facing the score, and under each team who
 * scored, put one in their own net, was booked or stood out. Who came on and
 * off is left to the lineups and the timeline, where it reads as a change.
 */
export function Scoreboard({
  session,
  match,
  events,
  home,
  away,
  squad,
  pages,
}: {
  session: Session
  match: Match
  events: readonly MatchEvent[]
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  pages: TeamPages
}) {
  const intl = useIntl()
  const marks = marksBySide(match, events)
  return (
    <section
      aria-label={intl.formatMessage({ id: 'match.score' })}
      className="@container rounded-2xl border border-border px-3 py-4 md:px-6 md:py-5"
      data-testid="scoreboard"
    >
      {/* Both sides lean on the score, so the eye reads one line across. */}
      <div className="mx-auto flex max-w-3xl items-start gap-2 @lg:gap-6">
        <Side
          session={session}
          team={home}
          marks={marks.home}
          squad={squad}
          pages={pages}
          align="end"
        />
        <div className="flex shrink-0 flex-col items-center gap-1 pt-1">
          <span
            className="font-display text-5xl leading-none tabular-nums @lg:text-6xl"
            data-testid="match-score"
          >
            {scoreText(scoreOf(match, events))}
          </span>
          {match.status === 'live' ? (
            <span className="text-sm font-semibold text-positive">
              <FormattedMessage id="matches.live" />
            </span>
          ) : null}
        </div>
        <Side
          session={session}
          team={away}
          marks={marks.away}
          squad={squad}
          pages={pages}
          align="start"
        />
      </div>
    </section>
  )
}

/** A team's badge and name, then what its players did, all toward the score. */
function Side({
  session,
  team,
  marks,
  squad,
  pages,
  align,
}: {
  session: Session
  team: TeamSheet
  marks: readonly PlayerMarks[]
  squad: Squad
  pages: TeamPages
  align: Align
}) {
  const shown = keyMarks(marks)
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-2',
        align === 'end' ? 'items-end text-right' : 'items-start text-left',
      )}
    >
      <TeamLink
        sessionId={session.id}
        teamId={team.id}
        pages={pages}
        className={cn(
          'flex max-w-full min-w-0 flex-col items-center gap-1 p-1 @lg:gap-3',
          align === 'end' ? '@lg:flex-row-reverse' : '@lg:flex-row',
        )}
      >
        <TeamBadge colours={team.colours} picture={teamPicture(team)} name={team.name} size="lg" />
        <span className="max-w-full truncate font-semibold @lg:text-lg">{team.name}</span>
      </TeamLink>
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
