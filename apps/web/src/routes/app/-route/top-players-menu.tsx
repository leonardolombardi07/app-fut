import { displayName, type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useGroupInsights, usePlayers } from '@/lib/data'
import { PlayerAvatar } from '../-shared/player-avatar'
import { ScoreChip, shownScore } from '../-shared/skill/score-chip'
import { topRated } from '../-shared/top-rated/top-rated'

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

/*
 * The Jogadores rail card: the group's podium by Nota. Loaded on its own the
 * first time it opens, as it computes the group's insights, which the shell
 * never does.
 */
export function TopPlayersMenu({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const insights = useGroupInsights(groupId)
  const players = usePlayers()
  const top = useMemo(() => topRated(insights.ratings, players), [insights.ratings, players])
  return (
    <div className="flex flex-col">
      {top.length === 0 ? (
        <p className="px-2 pb-2 text-sm text-text-muted">
          <FormattedMessage id="nav.top.empty" />
        </p>
      ) : (
        <ol className="flex flex-col">
          {top.map(({ player, rating }, index) => (
            <li key={player.id}>
              <Link
                to="/app/jogador/$playerId"
                params={{ playerId: player.id }}
                data-testid={`nav-top-${index + 1}`}
                className="flex min-h-12 items-center gap-3 rounded-lg px-2 hover:bg-surface-muted"
              >
                <Trophy
                  aria-hidden="true"
                  className={cn('size-5 shrink-0', medals[index] ?? 'text-text-muted')}
                />
                <span className="sr-only">
                  {intl.formatMessage({ id: 'nav.top.place' }, { place: index + 1 })}
                </span>
                <PlayerAvatar player={player} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {displayName(player)}
                </span>
                <ScoreChip value={shownScore(rating)} size="sm" />
              </Link>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-1 border-t border-border pt-1">
        <Link
          to="/app/grupo/$groupId/ranking"
          params={{ groupId }}
          data-testid="nav-roster-ranking"
          className="flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-muted"
        >
          <FormattedMessage id="nav.top.ranking" />
        </Link>
      </div>
    </div>
  )
}
