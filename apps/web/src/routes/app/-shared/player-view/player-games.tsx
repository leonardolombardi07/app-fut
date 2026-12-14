import { displayName, type GroupId, type PlayerHistoryDay, type PlayerId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { coreSubject, usePlayer } from '@/lib/data'
import { SideView } from '../side-view'
import { MatchHistory, type MatchFilter } from '../stats/match-history'
import { type Period } from '../stats/period'
import { allSources } from '../stats/scope'
import { useStats } from '../stats/use-stats'

/** A player's numbers on their profile cover their whole history in the group. */
export const wholeHistory: Period = { kind: 'all' }

const noDays: readonly PlayerHistoryDay[] = []

/** The same answer the profile's counts read, so "10 jogos" lists ten games. */
export function PlayerGames({
  groupId,
  playerId,
  filter,
}: {
  groupId: GroupId
  playerId: PlayerId
  /** As the count pressed: the wins from the wins. */
  filter: MatchFilter
}) {
  const { history } = useStats(groupId, wholeHistory, allSources, 'players', playerId)
  return <MatchHistory key={filter} days={history ?? noDays} initialFilter={filter} />
}

/**
 * Asks the group's statistics itself, so it follows new results while open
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
  const player = usePlayer(playerId, [coreSubject(groupId)])
  return (
    <SideView
      {...(player === undefined ? {} : { kicker: displayName(player) })}
      title={intl.formatMessage({ id: 'profile.games' })}
      onClose={onClose}
      testId="player-games-panel"
    >
      <PlayerGames groupId={groupId} playerId={playerId} filter={filter} />
    </SideView>
  )
}
