import { type Group, type GroupId, type PlayerHistoryDay } from '@repo/domain'
import { SideView } from '../side-view'
import { type Back } from './back-to-player'
import { MatchHistory, type HistoryFilter } from './match-history'

/**
 * A player's own games beside the screen, behind one of their numbers: all of
 * them, or those the number counts (the ones they scored in, for goals).
 * Never anyone else's, so it fits a page that crosses groups.
 */
export function GamesPanel({
  title,
  kicker,
  days,
  groups,
  filter,
  back,
  onClose,
}: {
  title: string
  kicker?: string
  /** Oldest first, as `playerHistory` gives them. */
  days: readonly PlayerHistoryDay[]
  groups?: ReadonlyMap<GroupId, Group> | undefined
  filter: HistoryFilter
  /** Opened from a player's panel: the way back to them. */
  back?: Back | undefined
  onClose: () => void
}) {
  return (
    <SideView
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      {...(back === undefined ? {} : { back })}
      onClose={onClose}
      testId="stats-games-panel"
    >
      <div className="@container">
        <MatchHistory days={days} groups={groups} initialFilter={filter} />
      </div>
    </SideView>
  )
}
