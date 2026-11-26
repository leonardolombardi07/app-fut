import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { useIntl } from 'react-intl'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { useGroup, useStanding, useViewer } from '@/lib/data'
import { Screen } from '../../-shared/screen'
import { OverviewTab } from './-index/overview-tab'
import { PlacesTab } from './-index/places-tab'
import { SettingsTab } from './-index/settings-tab'
import { GroupTab, seesSettings } from './-index/tabs'

const Search = z.object({ aba: GroupTab.optional().catch(undefined) })

export const Route = createFileRoute('/app/grupo/$groupId/')({
  validateSearch: Search,
  component: GroupScreen,
})

/**
 * The group itself: what everyone should know about it, where and when it
 * plays, and, for organizers, its settings. One tab per concern, named in the
 * address so a link can open any of them.
 */
function GroupScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const { aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { can } = useStanding(groupId, viewer.playerId)

  if (!group) return null
  const settings = seesSettings(can)
  const items: TabItem<GroupTab>[] = [
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'group.tab.overview' }),
      testId: 'tab-geral',
    },
    {
      value: 'locais',
      label: intl.formatMessage({ id: 'group.tab.places' }),
      testId: 'tab-locais',
    },
    ...(settings
      ? [
          {
            value: 'ajustes',
            label: intl.formatMessage({ id: 'group.tab.settings' }),
            testId: 'tab-ajustes',
          } satisfies TabItem<GroupTab>,
        ]
      : []),
  ]
  /* A member who follows an organizer's link to the settings lands on the overview. */
  const tab: GroupTab = aba === 'ajustes' && !settings ? 'geral' : (aba ?? 'geral')

  return (
    <Screen group={group} kicker={intl.formatMessage({ id: 'group.kicker' })} title={group.name}>
      <Tabs
        label={intl.formatMessage({ id: 'group.tabs' })}
        value={tab}
        onValueChange={(next) => {
          void navigate({ search: { aba: next === 'geral' ? undefined : next }, replace: true })
        }}
        items={items}
      >
        <TabPanel value="geral">
          <OverviewTab group={group} />
        </TabPanel>
        <TabPanel value="locais">
          <PlacesTab group={group} editable={can('group.edit')} />
        </TabPanel>
        {settings ? (
          <TabPanel value="ajustes">
            <SettingsTab group={group} can={can} />
          </TabPanel>
        ) : null}
      </Tabs>
    </Screen>
  )
}
