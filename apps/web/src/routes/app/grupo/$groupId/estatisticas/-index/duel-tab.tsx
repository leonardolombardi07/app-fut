import { type GroupId } from '@repo/domain'
import { type ComponentProps } from 'react'
import { type GroupInsights } from '@/lib/data'
import { WithBonds } from '../../../../-shared/compare/mano-a-mano'
import { Duel } from '../../../../-shared/stats/duel'

/**
 * The duel tab: Mano a mano with its radar and its ties. In a file of its own
 * so the screen loads it only once the tab is opened, or fetched when idle.
 */
export function DuelTab({
  groupId,
  insights,
  ...duel
}: { groupId: GroupId; insights: GroupInsights } & Omit<ComponentProps<typeof Duel>, 'bonds'>) {
  return (
    <WithBonds groupId={groupId} insights={insights}>
      {(bonds) => <Duel {...duel} {...(bonds === undefined ? {} : { bonds })} />}
    </WithBonds>
  )
}
