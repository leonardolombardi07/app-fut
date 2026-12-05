import { scoreOf, sideStart, type BoardTeam } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { scoreText, versus } from '@/lib/punctuation'
import { type SessionDay } from '../../../-shared/use-session-day'
import { useTeamName } from '@/lib/team-label'

/** What the team played today. */
export function TeamMatches({ team, day }: { team: BoardTeam; day: SessionDay }) {
  const teamName = useTeamName()
  const { play } = day
  const matches = play.matches.flatMap((match, index) => {
    if (match.homeTeamId !== team.id && match.awayTeamId !== team.id) return []
    const events = play.eventsByMatch.get(match.id) ?? []
    const home = sideStart(match, events, 'home')
    const away = sideStart(match, events, 'away')
    return home && away ? [{ match, number: index + 1, events, home, away }] : []
  })
  return matches.length === 0 ? (
    <p className="text-sm text-text-muted" data-testid="team-matches">
      <FormattedMessage id="team.matches.none" />
    </p>
  ) : (
    <ul className="max-w-xl divide-y divide-border" data-testid="team-matches">
      {matches.map(({ match, number, events, home, away }) => (
        <li key={match.id}>
          <Link
            to="/app/pelada/$sessionId/partidas/$matchId"
            params={{ sessionId: day.session.id, matchId: match.id }}
            className="flex min-h-12 items-center gap-2 text-sm hover:bg-surface-muted"
          >
            <span className="w-20 shrink-0 text-text-muted">
              <FormattedMessage id="match.title" values={{ number }} />
            </span>
            <TeamBadge
              colours={home.colours}
              picture={teamPicture(home)}
              name={teamName(home)}
              size="sm"
            />
            <span className="sr-only">{teamName(home)}</span>
            <span className="font-display text-xl">
              {match.status === 'scheduled' ? versus : scoreText(scoreOf(match, events))}
            </span>
            <TeamBadge
              colours={away.colours}
              picture={teamPicture(away)}
              name={teamName(away)}
              size="sm"
            />
            <span className="sr-only">{teamName(away)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
