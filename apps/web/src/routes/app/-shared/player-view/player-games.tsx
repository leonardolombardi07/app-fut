import { displayName, playerHistory, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useGroupInsights, usePlayer, type GroupInsights } from '@/lib/data'
import { SideView } from '../side-view'
import { MatchHistory, type MatchFilter } from '../stats/match-history'
import { type Period } from '../stats/period'
import { allSources } from '../stats/scope'
import { useStats } from '../stats/use-stats'

/** A player's numbers on their profile cover their whole history in the group. */
export const wholeHistory: Period = { kind: 'all' }

/** The same projection the profile's counts read, so "10 jogos" lists ten games. */
export function PlayerGames({
  groupId,
  insights,
  playerId,
  filter,
}: {
  groupId: GroupId
  insights: GroupInsights
  playerId: PlayerId
  /** As the count pressed: the wins from the wins. */
  filter: MatchFilter
}) {
  const { stats, input } = useStats(groupId, insights, wholeHistory, allSources, 'players')
  const row = stats.players.get(playerId)
  const days = useMemo(() => playerHistory(input, row), [input, row])
  return <MatchHistory key={filter} days={days} initialFilter={filter} />
}

/**
 * Reads the group's history itself, so it follows new results while open
 * instead of keeping what was there when it was opened.
 */
export function PlayerGamesSide({
  groupId,
  playerId,
  filter,
  onClose,
}: {
  groupId: GroupId
  playerId: PlayerId
  filter: MatchFilter
  onClose: () => void
}) {
  const intl = useIntl()
  const insights = useGroupInsights(groupId)
  const player = usePlayer(playerId)
  return (
    <SideView
      {...(player === undefined ? {} : { kicker: displayName(player) })}
      title={intl.formatMessage({ id: 'profile.games' })}
      onClose={onClose}
      testId="player-games-panel"
    >
      <PlayerGames groupId={groupId} insights={insights} playerId={playerId} filter={filter} />
    </SideView>
  )
}
