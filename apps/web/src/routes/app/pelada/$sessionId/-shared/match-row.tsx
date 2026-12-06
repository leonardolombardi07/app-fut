import {
  matchResultOf,
  sideStart,
  type Match,
  type MatchEvent,
  type SessionId,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Play } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { ResultNote } from '@/lib/match-result'
import { withKicks } from '@/lib/punctuation'
import { besideOnClick } from '../../../-shared/player-peek'
import { TeamLink, type TeamPages } from './team-link'
import { useTeamName } from '@/lib/team-label'

type Side = NonNullable<ReturnType<typeof sideStart>>

/**
 * A match as a scoreboard card: both sides stacked, each with its own score,
 * the winner marked and the loser dimmed, and the status in a column of its
 * own. A live match has no loser yet, so nothing is dimmed.
 *
 * With `open`, the whole card leads to the match and each team's name to its
 * page: the match link lies under the card, so the two never nest.
 */
export function MatchRow({
  match,
  number,
  events,
  open,
  pages,
  onOpenTeam,
  featured = false,
}: {
  match: Match
  number: number
  events: readonly MatchEvent[]
  /**
   * The card is a link to the match, with this test id; with `onOpen`, a
   * plain click shows the match beside the screen instead.
   */
  open?: { sessionId: SessionId; testId: string; onOpen?: () => void }
  pages?: TeamPages | undefined
  /** A team's name shows the team beside the screen instead of going to its page. */
  onOpenTeam?: ((teamId: TeamId) => void) | undefined
  /** The day's only match: larger, as the one game everyone talks about. */
  featured?: boolean
}) {
  const teamName = useTeamName()
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return null
  const result = matchResultOf(match, events)
  const { score, decider } = result
  /* The game's winner: a shoot-out's is marked won, while the numbers still count a draw. */
  const winner = match.status === 'finished' ? result.winner : undefined
  const settled = match.status === 'finished' && result.winner !== undefined
  const kicks = decider?.kind === 'shootout' ? (decider.score ?? decider.state?.scored) : undefined
  const sessionId = match.context.kind === 'session' ? match.context.sessionId : undefined
  return (
    <span
      className={cn(
        'relative flex w-full items-center gap-3',
        featured ? 'min-h-32 py-4' : 'min-h-20 py-3',
        open && '-mx-2 w-auto flex-1 px-2',
      )}
    >
      {open ? (
        <Link
          to="/app/pelada/$sessionId/partidas/$matchId"
          params={{ sessionId: open.sessionId, matchId: match.id }}
          data-testid={open.testId}
          onClick={besideOnClick(open.onOpen)}
          className="absolute inset-0 rounded-xl hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        >
          <span className="sr-only">
            <FormattedMessage id="match.title" values={{ number }} />
          </span>
        </Link>
      ) : null}
      {/* Above the match link for the eye; taps pass through to it, except on a team's name. */}
      <span
        className={cn(
          'relative flex min-w-0 flex-1 flex-col',
          featured ? 'gap-3' : 'gap-2',
          open && 'pointer-events-none',
        )}
      >
        {[home, away].map((side, index) => (
          <SideLine
            key={side.id}
            side={side}
            goals={index === 0 ? score.home : score.away}
            kicks={kicks === undefined ? undefined : index === 0 ? kicks.home : kicks.away}
            result={resultOf(winner, settled, index === 0 ? 'home' : 'away')}
            sessionId={sessionId}
            pages={pages}
            onOpenTeam={onOpenTeam}
            featured={featured}
          />
        ))}
        {result.extraTime !== undefined || decider?.kind === 'call' ? (
          <ResultNote
            result={result}
            names={{ home: teamName(home), away: teamName(away) }}
            className="block"
          />
        ) : null}
      </span>
      <span
        className={cn(
          'relative flex shrink-0 flex-col items-center justify-center gap-0.5 self-stretch border-l border-border pl-3 text-center text-sm',
          featured ? 'w-24' : 'w-20',
          open && 'pointer-events-none',
        )}
      >
        <Status status={match.status} />
        <span className="text-xs text-text-muted">
          <FormattedMessage id="match.title" values={{ number }} />
        </span>
      </span>
    </span>
  )
}

type Result = 'won' | 'lost' | 'open'

function resultOf(
  winner: 'home' | 'away' | undefined,
  settled: boolean,
  side: 'home' | 'away',
): Result {
  if (!settled || winner === undefined) return 'open'
  return winner === side ? 'won' : 'lost'
}

function SideLine({
  side,
  goals,
  kicks,
  result,
  sessionId,
  pages,
  onOpenTeam,
  featured,
}: {
  side: Side
  goals: number
  /** Its shoot-out kicks scored, after the goals in parentheses: "2 (4)". */
  kicks: number | undefined
  result: Result
  sessionId: SessionId | undefined
  pages: TeamPages | undefined
  onOpenTeam: ((teamId: TeamId) => void) | undefined
  featured: boolean
}) {
  const teamName = useTeamName()
  const team = (
    <>
      <TeamBadge
        colours={side.colours}
        picture={teamPicture(side)}
        name={teamName(side)}
        size={featured ? 'base' : 'sm'}
      />
      <span className={cn('min-w-0 truncate font-semibold', featured && 'text-lg')}>
        {teamName(side)}
      </span>
    </>
  )
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-2',
        result === 'lost' ? 'text-text-muted' : 'text-text',
      )}
    >
      <span className="flex min-w-0 flex-1">
        {sessionId === undefined ? (
          <span className="flex min-w-0 items-center gap-2">{team}</span>
        ) : (
          <TeamLink
            sessionId={sessionId}
            teamId={side.id}
            pages={pages}
            onOpen={
              onOpenTeam === undefined
                ? undefined
                : () => {
                    onOpenTeam(side.id)
                  }
            }
            className="pointer-events-auto flex min-h-8 min-w-0 items-center gap-2"
          >
            {team}
          </TeamLink>
        )}
      </span>
      <span
        className={cn(
          'shrink-0 text-right tabular-nums',
          featured ? 'font-display text-4xl leading-none' : 'text-lg font-bold',
          kicks === undefined && (featured ? 'w-10' : 'w-6'),
        )}
      >
        {kicks === undefined ? goals : withKicks(goals, kicks)}
      </span>
      <span className="flex w-3 shrink-0 justify-center">
        {result === 'won' ? (
          <>
            <Play aria-hidden="true" className="size-2.5 rotate-180 fill-current" />
            <span className="sr-only">
              <FormattedMessage id="matches.won" />
            </span>
          </>
        ) : null}
      </span>
    </span>
  )
}

function Status({ status }: { status: Match['status'] }) {
  switch (status) {
    case 'live':
      return (
        <span className="font-semibold text-positive">
          <FormattedMessage id="matches.live" />
        </span>
      )
    case 'finished':
      return (
        <span className="font-semibold">
          <FormattedMessage id="matches.finished" />
        </span>
      )
    case 'scheduled':
      return (
        <span className="font-semibold text-text-muted">
          <FormattedMessage id="matches.scheduled" />
        </span>
      )
    case 'discarded':
      return (
        <span className="font-semibold text-text-muted">
          <FormattedMessage id="matches.discarded" />
        </span>
      )
  }
}
