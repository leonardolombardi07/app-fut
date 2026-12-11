import { type Competition } from '@repo/domain'
import { MapPin } from 'lucide-react'
import { type ComponentType } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { useChampionship } from '@/lib/competition/use-championship'
import {
  AboutIcon,
  RulesIcon,
  ScheduleIcon,
  SessionsIcon,
} from '../../../../-shared/destination-icons'
import { PlacesEditor } from '../../../../-shared/places/places-sheet'
import { DatesTab } from './dates-tab'
import { GeneralTab } from './general-tab'
import { PlayTab } from './play-tab'
import { RulesTab } from './rules-tab'
import { type SettingsTab } from './settings-tab'

/** The icons the app already draws for each of these things, the pelada's settings' too. */
const tabIcons = {
  general: AboutIcon,
  dates: ScheduleIcon,
  places: MapPin,
  play: SessionsIcon,
  rules: RulesIcon,
} as const satisfies Record<SettingsTab, ComponentType>

/**
 * Everything a championship holds that its organizers set, in one sheet with
 * the pelada's shell and tabs. Unlike the pelada's it has no Save: every
 * control applies at once (architecture.md 19), and what cannot be taken back
 * (a new team size, games sent back to "sem data", deleting it) asks first
 * where it is.
 */
export function SettingsSheet({
  open,
  onOpenChange,
  competition,
  tab,
  onTabChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  competition: Competition
  tab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
}) {
  const intl = useIntl()
  /* Read only while open: lazily loaded, it is mounted only then (`lazySheet`). */
  const championship = useChampionship(competition)
  const title = intl.formatMessage({ id: 'championship.settings' })
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      /* The places tab's explanation follows the tab shown, behind the header's "?". */
      {...(tab === 'places'
        ? { help: intl.formatMessage({ id: 'places.description.competition' }) }
        : {})}
      testId="championship-settings"
      /* Nothing waits to be saved: the footer only closes it, nearest the thumb. */
      footer={
        <Button
          fullWidth
          variant="secondary"
          data-testid="championship-settings-done"
          onClick={() => {
            onOpenChange(false)
          }}
        >
          <FormattedMessage id="championship.settings.done" />
        </Button>
      }
    >
      <Tabs
        label={title}
        value={tab}
        onValueChange={onTabChange}
        items={(['general', 'dates', 'places', 'play', 'rules'] as const).map((value) => {
          const Icon = tabIcons[value]
          return {
            value,
            label: intl.formatMessage({ id: `championship.settings.tab.${value}` }),
            icon: <Icon />,
            testId: `championship-settings-${value}`,
          }
        })}
      >
        <TabPanel value="general" className="flex flex-col gap-6">
          <GeneralTab competition={competition} />
        </TabPanel>
        <TabPanel value="dates">
          <DatesTab championship={championship} />
        </TabPanel>
        <TabPanel value="places" className="flex flex-col gap-4">
          <PlacesEditor target={{ kind: 'competition', competition }} />
        </TabPanel>
        <TabPanel value="play">
          <PlayTab
            championship={championship}
            onLeave={() => {
              onOpenChange(false)
            }}
          />
        </TabPanel>
        <TabPanel value="rules">
          <RulesTab championship={championship} />
        </TabPanel>
      </Tabs>
    </Sheet>
  )
}
