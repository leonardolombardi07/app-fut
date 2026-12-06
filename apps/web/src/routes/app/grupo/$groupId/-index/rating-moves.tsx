import { type GroupId, type OverallChange, type Player } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { now, usePlayers, type GroupInsights } from '@/lib/data'
import { PlayerRow } from '../../../-shared/player-row'
import { EmptyBlock } from './empty-block'
import { Section } from '../../../-shared/screen'
import { ScoreChange } from '../../../-shared/skill/score-change'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'

/** How far back a change still counts as news on the group's page. */
const recentMs = 30 * 24 * 60 * 60 * 1000
/** Rows the section shows: the biggest rises and the biggest falls, half each when there are more. */
const shown = 6

type Move = { player: Player; change: OverallChange }

/** The biggest rises on top and the biggest falls at the bottom, at most `shown` of them. */
function picked(moves: Move[]): Move[] {
  const sorted = [...moves].sort(
    (a, b) => b.change.delta - a.change.delta || b.change.at.localeCompare(a.change.at),
  )
  if (sorted.length <= shown) return sorted
  const rises = sorted.filter((move) => move.change.delta > 0)
  const falls = sorted.filter((move) => move.change.delta < 0)
  /* Half each, and whatever one side does not use goes to the other. */
  const fallCount = Math.min(falls.length, Math.max(shown / 2, shown - rises.length))
  return [...rises.slice(0, shown - fallCount), ...falls.slice(falls.length - fallCount)]
}

/**
 * Who the organizers moved up or down lately, like the rating update of a
 * football game: each player's overall now and how far it moved. When
 * nobody's overall moved in the last month the section stays and says so.
 */
export function RatingMoves({ groupId, insights }: { groupId: GroupId; insights: GroupInsights }) {
  const intl = useIntl()
  const format = useFormat()
  const players = usePlayers()
  const moves = useMemo(() => {
    const since = new Date(Date.parse(now()) - recentMs).toISOString()
    return picked(
      [...insights.overallChanges].flatMap(([playerId, change]) => {
        const player = players.get(playerId)
        return player && change.at >= since ? [{ player, change }] : []
      }),
    )
  }, [insights.overallChanges, players])

  return (
    <Section
      title={intl.formatMessage({ id: 'home.moves.title' })}
      action={
        <Link
          to="/app/grupo/$groupId/jogadores"
          params={{ groupId }}
          className="text-sm font-semibold underline underline-offset-4"
        >
          <FormattedMessage id="common.seeAll" />
        </Link>
      }
    >
      {moves.length === 0 ? (
        <EmptyBlock testId="rating-moves-empty">
          <FormattedMessage id="home.moves.empty" />
        </EmptyBlock>
      ) : (
        <ol
          className="divide-y divide-border"
          aria-label={intl.formatMessage({ id: 'home.moves.list' })}
          data-testid="rating-moves"
        >
          {moves.map(({ player, change }) => (
            <PlayerRow
              key={player.id}
              player={player}
              detail={
                <FormattedMessage
                  id="home.moves.when"
                  values={{
                    date: intl.formatDate(change.at, { day: 'numeric', month: 'short' }),
                  }}
                />
              }
              trailing={
                <span className="flex items-center gap-3">
                  <ScoreChange change={change} className="w-10 justify-end" />
                  {/* The organizers' overall, not the rating: a plain number, unlike the ranking's box. */}
                  <span className="flex w-12 flex-col items-end leading-none">
                    <span className="text-xs text-text-muted">
                      <FormattedMessage id="attribute.table.general" />
                      <span className="sr-only">{space}</span>
                    </span>
                    <span className="font-display text-2xl tabular-nums">
                      {format.score(change.to)}
                    </span>
                  </span>
                </span>
              }
            />
          ))}
        </ol>
      )}
    </Section>
  )
}
