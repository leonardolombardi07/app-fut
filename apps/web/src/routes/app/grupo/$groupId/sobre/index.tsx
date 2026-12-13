import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { useIntl } from 'react-intl'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { useGroup, useStanding, useViewer } from '@/lib/data'
import { Screen, Section } from '../../../-shared/screen'
import { aboutTabs } from '../../../-shared/about-tabs'
import { GroupTab } from '../../../-shared/group-tabs'
import { AccessTab } from './-index/access-tab'
import { DeleteGroup } from './-index/delete-group'
import { FeesTab } from './-index/fees-tab'
import { Identity } from './-index/identity'
import { LedgerTab } from './-index/ledger-tab'
import { Organizers } from './-index/organizers'
import { OverviewTab } from './-index/overview-tab'
import { PlacesTab } from './-index/places-tab'
import { RotationTab } from './-index/rotation-tab'
import { pageHead } from '@/lib/head'

const Search = z.object({ aba: GroupTab.optional().catch(undefined) })

export const Route = createFileRoute('/app/grupo/$groupId/sobre/')({
  head: () => pageHead({ title: 'meta.group.about.title' }),
  validateSearch: Search,
  component: GroupScreen,
})

/**
 * One tab per part of the group, named in the address so a link can open any
 * of them. Every role sees every tab; a role only takes away the controls.
 */
function GroupScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const { aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { can, standing } = useStanding(groupId, viewer.playerId)

  if (!group) return null
  const items: TabItem<GroupTab>[] = aboutTabs.map(({ id, label, icon: Icon }) => ({
    value: id,
    label: intl.formatMessage({ id: label }),
    icon: <Icon />,
    testId: `tab-${id}`,
  }))

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'nav.about' })}
      {...(can('group.edit') ? { actions: <DeleteGroup group={group} /> } : {})}
    >
      <Tabs
        label={intl.formatMessage({ id: 'group.tabs' })}
        value={aba ?? 'geral'}
        onValueChange={(next) => {
          void navigate({ search: { aba: next === 'geral' ? undefined : next }, replace: true })
        }}
        items={items}
      >
        <TabPanel value="geral">
          <OverviewTab group={group} can={can} standing={standing} />
        </TabPanel>
        <TabPanel value="dias">
          <PlacesTab group={group} editable={can('group.edit')} />
        </TabPanel>
        <TabPanel value="rodizio">
          <RotationTab group={group} editable={can('session.manage')} />
        </TabPanel>
        <TabPanel value="organizadores">
          <div className="max-w-2xl">
            <Organizers
              group={group}
              editable={can('roster.edit')}
              outside={standing === 'outsider'}
            />
          </div>
        </TabPanel>
        <TabPanel value="valores">
          <FeesTab group={group} editable={can('ledger.edit')} />
        </TabPanel>
        <TabPanel value="visual">
          <div className="max-w-2xl">
            <Section title={intl.formatMessage({ id: 'settings.identity.title' })}>
              <Identity group={group} editable={can('group.edit')} />
            </Section>
          </div>
        </TabPanel>
        <TabPanel value="autorizacoes">
          <AccessTab group={group} can={can} />
        </TabPanel>
        <TabPanel value="caixa">
          <LedgerTab group={group} standing={standing} editable={can('ledger.edit')} />
        </TabPanel>
      </Tabs>
    </Screen>
  )
}
