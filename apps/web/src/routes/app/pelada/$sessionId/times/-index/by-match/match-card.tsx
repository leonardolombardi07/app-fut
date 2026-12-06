import { matchResultOf, type DayTeamsMatch, type TeamSheet, type TeamStoryRow } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { dot, scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../../../../-shared/use-squad'
import { type ResenhaSide } from '../../../-shared/side-views'
import { TeamLink, type TeamPages } from '../../../-shared/team-link'
import { type SessionDay } from '../../../-shared/use-session-day'
import { SquadList } from './squad-list'

/** A shirt's badge and name, leading to the team as it played that day. */
export function ShirtName({
  sheet,
  sessionId,
  pages,
  side,
}: {
  sheet: TeamSheet
  sessionId: SessionDay['session']['id']
  pages: TeamPages
  side: ResenhaSide | undefined
}) {
  const teamName = useTeamName()
  const name = teamName(sheet)
  return (
    <TeamLink
      sessionId={sessionId}
      teamId={sheet.id}
      pages={pages}
      className="flex min-w-0 items-center gap-1.5"
      onOpen={
        side === undefined
          ? undefined
          : () => {
              side.team(sheet.id)
            }
      }
    >
      <TeamBadge colours={sheet.colours} picture={teamPicture(sheet)} name={name} size="sm" />
      <span className="min-w-0 truncate font-display text-lg leading-none uppercase">{name}</span>
    </TeamLink>
  )
}

/**
 * One match of the day as a card: its number and score, which open it, and
 * its two teams side by side as they played.
 */
export function MatchCard({
  row,
  day,
  squad,
  pages,
  side,
  menu,
  footer,
}: {
  row: DayTeamsMatch
  day: SessionDay
  squad: Squad
  pages: TeamPages
  side: ResenhaSide | undefined
  /** What whoever runs the board can do with one of its sides. */
  menu: (story: TeamStoryRow) => ReactNode
  /** Under the live match: who is outside now. */
  footer?: ReactNode
}) {
  const { match, events, number } = row
  const { session, play } = day
  const live = match.status === 'live'
  return (
    <article
      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border p-3"
      data-testid={`teams-day-match-${match.id}`}
    >
      <Link
        to="/app/pelada/$sessionId/partidas/$matchId"
        params={{ sessionId: session.id, matchId: match.id }}
        className="-m-1 flex min-h-11 items-center gap-2 rounded-xl p-1 hover:bg-surface-muted"
      >
        <span className="min-w-0 flex-1 truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="match.title" values={{ number }} />
          {live ? (
            <>
              {dot}
              <span className="text-positive">
                <FormattedMessage id="teamsDay.live" />
              </span>
            </>
          ) : null}
        </span>
        <span className="shrink-0 font-display text-2xl leading-none">
          {scoreText(matchResultOf(match, events).score)}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
      </Link>
      <div className="grid grid-cols-2 gap-3">
        {[row.home, row.away].map((story, index) =>
          story === undefined ? (
            <div key={index} />
          ) : (
            <section key={story.sheet.id} className="flex min-w-0 flex-col gap-1">
              <div className="flex min-h-9 items-center gap-1">
                <h3 className="min-w-0 flex-1">
                  <ShirtName sheet={story.sheet} sessionId={session.id} pages={pages} side={side} />
                </h3>
                {menu(story)}
              </div>
              <SquadList row={story} squad={squad} teams={play.teams} />
            </section>
          ),
        )}
      </div>
      {footer}
    </article>
  )
}
