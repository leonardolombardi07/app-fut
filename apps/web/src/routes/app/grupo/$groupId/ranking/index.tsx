import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { useGroup, useGroupInsights, useMemberships, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { PlayerRow } from '../../../-shared/player-row'
import { Screen } from '../../../-shared/screen'
import { dot } from '@/lib/punctuation'

export const Route = createFileRoute('/app/grupo/$groupId/ranking/')({
  component: RankingScreen,
})

type SortKey = 'rating' | 'goals' | 'wins' | 'games'
const sortKeys: readonly SortKey[] = ['rating', 'goals', 'wins', 'games']
const sortLabel: Record<SortKey, MessageKey> = {
  rating: 'ranking.sort.rating',
  goals: 'ranking.sort.goals',
  wins: 'ranking.sort.wins',
  games: 'ranking.sort.games',
}

function RankingScreen() {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = Route.useParams()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const insights = useGroupInsights(groupId)
  const [sort, setSort] = useState<SortKey>('rating')

  const rows = useMemo(() => {
    const all = memberships.flatMap((membership) => {
      const player = players.get(membership.playerId)
      const rating = insights.ratings.get(membership.playerId)
      if (!player || !rating) return []
      const record = insights.records.get(membership.playerId)
      return [
        {
          player,
          rating: rating.value,
          goals: record?.goals ?? 0,
          wins: record?.won ?? 0,
          games: record?.games ?? 0,
          drawn: record?.drawn ?? 0,
          lost: record?.lost ?? 0,
        },
      ]
    })
    return all.sort((a, b) => b[sort] - a[sort] || b.rating - a.rating)
  }, [memberships, players, insights, sort])

  const hasGames = rows.some((row) => row.games > 0)

  function metric(row: (typeof rows)[number]): string {
    return sort === 'rating' ? format.rating(row.rating) : String(row[sort])
  }

  return (
    <Screen kicker={group?.name ?? ''} title={intl.formatMessage({ id: 'ranking.title' })}>
      <Segmented
        label={intl.formatMessage({ id: 'ranking.sort' })}
        value={sort}
        onValueChange={setSort}
        options={sortKeys.map((key) => ({
          value: key,
          label: intl.formatMessage({ id: sortLabel[key] }),
        }))}
      />
      {hasGames ? (
        <ol className="divide-y divide-border" data-testid="ranking-list">
          {rows.map((row, index) => (
            <PlayerRow
              key={row.player.id}
              player={row.player}
              leading={
                <span className="w-6 text-center font-display text-xl text-text-muted">
                  {index + 1}
                </span>
              }
              detail={
                <>
                  <FormattedMessage
                    id="ranking.record"
                    values={{ won: row.wins, drawn: row.drawn, lost: row.lost }}
                  />
                  {dot}
                  <FormattedMessage id="ranking.row.games" values={{ count: row.games }} />
                </>
              }
              trailing={
                <span
                  className="font-display text-3xl"
                  aria-label={intl.formatMessage(
                    { id: `ranking.row.${sort}` },
                    sort === 'rating' ? { value: metric(row) } : { count: row[sort] },
                  )}
                >
                  {metric(row)}
                </span>
              }
            />
          ))}
        </ol>
      ) : (
        <EmptyState
          title={intl.formatMessage({ id: 'ranking.empty.title' })}
          description={intl.formatMessage({ id: 'ranking.empty.description' })}
        />
      )}
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ranking.transparent" />
      </p>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ranking.quality" />
      </p>
    </Screen>
  )
}
