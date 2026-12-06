import { sideStart, type BoardTeam, type Side } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { settledTies } from '@/lib/competition/tie-of'
import { gameResultOf, ResultNote } from '@/lib/match-result'
import { scoreText, versus } from '@/lib/punctuation'
import { type Championship } from '@/lib/competition/use-championship'
import { useTeamName } from '@/lib/team-label'

/**
 * The team's games in the championship, played and to play. Who played a
 * game is what it kept when it started (`sideStart`); a game still to play
 * names the team that holds its place now. Each opens its page.
 */
export function TeamGames({ team, championship }: { team: BoardTeam; championship: Championship }) {
  const teamName = useTeamName()
  const settled = settledTies(championship.view)
  const games = championship.matches.flatMap((match) => {
    if (match.status === 'discarded' || match.context.kind !== 'competition') return []
    if (match.homeTeamId !== team.id && match.awayTeamId !== team.id) return []
    const events = championship.events.get(match.id) ?? []
    function sideOf(side: Side) {
      const id = side === 'home' ? match.homeTeamId : match.awayTeamId
      return sideStart(match, events, side) ?? championship.teams.get(id)
    }
    const home = sideOf('home')
    const away = sideOf('away')
    const played = championship.played(match)
    return home && away ? [{ match, round: match.context.round, home, away, played, events }] : []
  })
  return games.length === 0 ? (
    <p className="text-sm text-text-muted" data-testid="team-matches">
      <FormattedMessage id="team.matches.none" />
    </p>
  ) : (
    <ul className="max-w-xl divide-y divide-border" data-testid="team-matches">
      {games.map(({ match, round, home, away, played, events }) => (
        <li key={match.id}>
          {/* The whole row opens the game's page, as a pelada team's matches open theirs. */}
          <Link
            to="/app/campeonatos/$competitionId/jogos/$matchId"
            params={{ competitionId: championship.competition.id, matchId: match.id }}
            data-testid={`team-game-${match.id}`}
            className="flex min-h-12 items-center gap-2 rounded-lg text-sm hover:bg-surface-muted"
          >
            <span className="w-20 shrink-0 text-text-muted">
              <FormattedMessage id="competition.round" values={{ round }} />
            </span>
            <TeamBadge
              colours={home.colours}
              picture={teamPicture(home)}
              name={teamName(home)}
              size="sm"
            />
            <span className="sr-only">{teamName(home)}</span>
            <span className="font-display text-xl">
              {played
                ? scoreText(gameResultOf(match, events, settled.get(match.id)).score)
                : versus}
            </span>
            <TeamBadge
              colours={away.colours}
              picture={teamPicture(away)}
              name={teamName(away)}
              size="sm"
            />
            <span className="sr-only">{teamName(away)}</span>
            {played ? (
              <ResultNote
                result={gameResultOf(match, events, settled.get(match.id))}
                names={{ home: teamName(home), away: teamName(away) }}
                tie={settled.get(match.id)}
                className="min-w-0 truncate"
              />
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}
