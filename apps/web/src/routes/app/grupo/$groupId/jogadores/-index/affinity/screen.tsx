import { type GroupId } from '@repo/domain'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { useGroup, type GroupInsights } from '@/lib/data'
import { onDemand } from '@/lib/on-demand'
import { Screen } from '../../../../../-shared/screen'
import { Bar } from '../../../../../-shared/screen-skeleton'
import { type PlayersTab } from '../search'

/** The matrix, the list and their sheets load with the tab, not with Jogadores. */
export const affinityTab = onDemand(() =>
  import('./affinity-tab').then((module) => module.AffinityTab),
)
const AffinityTab = affinityTab.Component

const rows = Array.from({ length: 8 }, (_, index) => index)

/**
 * The whole group's affinity as a view of Jogadores, under the same row of
 * tabs as the table and the statistics. Only for who may see ties.
 */
export function AffinityScreen({
  groupId,
  insights,
  editable,
  tab,
  items,
  onTabChange,
}: {
  groupId: GroupId
  insights: GroupInsights
  editable: boolean
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
  onTabChange: (tab: PlayersTab) => void
}) {
  const intl = useIntl()
  const group = useGroup(groupId)
  return (
    <Screen group={group} title={intl.formatMessage({ id: 'roster.title' })}>
      <Tabs
        label={intl.formatMessage({ id: 'roster.tabs' })}
        value={tab}
        onValueChange={onTabChange}
        items={items}
      >
        <TabPanel value="afinidade" className="flex flex-col gap-4 pt-4">
          <Suspense
            fallback={
              <div className="flex flex-col gap-3">
                <Bar className="h-11 w-full rounded-full @2xl/screen:w-80 md:h-9" />
                {rows.map((row) => (
                  <Bar key={row} className="h-12 w-full" />
                ))}
              </div>
            }
          >
            <AffinityTab groupId={groupId} insights={insights} editable={editable} />
          </Suspense>
        </TabPanel>
      </Tabs>
    </Screen>
  )
}
