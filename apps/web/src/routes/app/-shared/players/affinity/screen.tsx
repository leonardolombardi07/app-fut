import { Suspense, useRef } from 'react'
import { useIntl } from 'react-intl'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { onDemand } from '@/lib/on-demand'
import { Bar } from '../../screen-skeleton'
import { PlayersFrame } from '../frame'
import { type PlayersMember, type PlayersPlace, type PlayersRouting } from '../scope'
import { type PlayersTab } from '../search'

/** The matrix, the list and their sheets load with the tab, not with Jogadores. */
export const affinityTab = onDemand(() =>
  import('./affinity-tab').then((module) => module.AffinityTab),
)
const AffinityTab = affinityTab.Component

const rows = Array.from({ length: 8 }, (_, index) => index)

/**
 * The affinity as a view of Jogadores, under the same row of tabs as the
 * table and the numbers: the whole group's on its page, the ties among a
 * pelada's or a championship's people inside theirs. Only for who may see
 * ties.
 */
export function AffinityScreen({
  place,
  member,
  routing,
  tab,
  items,
  onTabChange,
}: {
  place: PlayersPlace
  member: PlayersMember
  routing: PlayersRouting
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
  onTabChange: (tab: PlayersTab) => void
}) {
  const intl = useIntl()
  const container = useRef<HTMLDivElement>(null)
  return (
    <PlayersFrame place={place} containerRef={container}>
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
                <Bar className="h-11 w-full rounded-full @2xl/views:w-80 md:h-9" />
                {rows.map((row) => (
                  <Bar key={row} className="h-12 w-full" />
                ))}
              </div>
            }
          >
            <AffinityTab
              groupId={member.groupId}
              insights={member.insights}
              editable={member.can('ties.edit')}
              among={place.tiesAmong}
              nivel={routing.search.nivel}
              modo={routing.search.modo}
              onSearch={routing.onSearch}
            />
          </Suspense>
        </TabPanel>
      </Tabs>
    </PlayersFrame>
  )
}
