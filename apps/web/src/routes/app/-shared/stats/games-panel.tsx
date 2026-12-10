import { type GroupId, type PlayerHistoryDay } from '@repo/domain'
import { type GroupLook } from '../group-mark'
import { SideView } from '../side-view'
import { type Back } from './back-to-player'
import { MatchHistory, type HistoryFilter } from './match-history'

/** A player's own games, never anyone else's, so it fits a page that crosses groups. */
export function GamesPanel({
  title,
  kicker,
  days,
  groups,
  closed,
  filter,
  back,
  onClose,
}: {
  title: string
  kicker?: string
  /** Oldest first, as `playerHistory` gives them. */
  days: readonly PlayerHistoryDay[]
  groups?: ReadonlyMap<GroupId, GroupLook> | undefined
  /** Groups the viewer is not in: their days lead nowhere (`MatchHistory`). */
  closed?: ReadonlySet<GroupId> | undefined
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
        <MatchHistory days={days} groups={groups} closed={closed} initialFilter={filter} />
      </div>
    </SideView>
  )
}
