import { type GroupId, type PlayerId } from '@repo/domain'
import { useAskAhead, useAskFactsAhead, useInGroup } from '@/lib/data'
import { useOrderedSessions } from '../../../-shared/recent/recent'
import { allSources } from '../../../-shared/stats/scope'
import { useAskStats } from '../../../-shared/stats/use-stats'
import { useWholeMoneyInput } from '../../../-shared/whole-money'
import { useMyNumbersPeriod } from './my-numbers'

/**
 * What the home's blocks read, asked together once the group's core is in
 * (C26.1, the first visit). Each block reads below a read that suspends, so
 * asked by the blocks they left one after another: the form, then the
 * invitations, then the facts, the money and the year's numbers, then the
 * answer panel's profile. The same inputs and the same gates as the blocks,
 * so they find these answers and nobody asks what the home never would.
 * Every input here needs the core: who is a member, the group's clock, its
 * open peladas. What depends on an answer (the last day played, from the
 * facts) still waits for it.
 */
export function useAskHomeAhead(groupId: GroupId, viewerId: PlayerId): void {
  const inGroup = useInGroup(groupId)
  useAskAhead('groupForm', inGroup ? { groupId } : undefined)
  useAskAhead('myCalls', {})
  useAskAhead('groupMoneyOnPage', useWholeMoneyInput(groupId))
  useAskFactsAhead(groupId)
  useAskStats(groupId, useMyNumbersPeriod(), allSources, 'players', viewerId)
  /* The answer panel is in the lead pelada's card, the first open one not yet past. */
  const lead = useOrderedSessions(groupId)?.find((item) => item.phase !== 'history')
  useAskAhead('trustProfile', lead === undefined ? undefined : { groupId, playerIds: [viewerId] })
}
