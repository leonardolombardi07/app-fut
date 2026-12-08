import { useDeferredValue, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { type TabItem } from '@/components/ui/tabs'
import { AffinityScreen, affinityTab } from './affinity/screen'
import { viewOf } from './numbers'
import { Roster } from './roster'
import { type PlayersPlace, type PlayersRouting } from './scope'
import { type PlayersTab } from './search'
import { tabItems, tabOf } from './tab-items'

/**
 * The people, the numbers and the affinity are separate components, so the
 * roster never pays for the numbers' computing. The numbers come from the
 * route, which knows what its scope counts.
 */
export function Players({
  place,
  routing,
  numbers,
}: {
  place: PlayersPlace
  routing: PlayersRouting
  numbers: (view: { tab: PlayersTab; items: readonly TabItem<PlayersTab>[] }) => ReactNode
}) {
  const intl = useIntl()
  const { aba, vista } = routing.search
  const { member } = place
  const seesTies = member?.can('ties.view') === true
  const asked = tabOf(aba)
  const tab: PlayersTab = asked === 'afinidade' && !seesTies ? 'elenco' : asked
  const drawn = useDeferredValue(tab)
  const items = tabItems(intl, seesTies, { afinidade: affinityTab.preload })
  function onTabChange(next: PlayersTab): void {
    /* The numbers' filters stay in the address, for the way back to them; affinity's go with it. */
    routing.onSearch({
      aba: next === 'elenco' ? undefined : next,
      vista: viewOf(aba, vista),
      /* The column a ranking opened the table on belongs to the rankings. */
      ...(next === 'rankings' ? {} : { ordem: undefined }),
      ...(next === 'afinidade' ? {} : { nivel: undefined, modo: undefined }),
    })
  }
  if (drawn === 'afinidade' && member !== undefined) {
    return (
      <AffinityScreen
        place={place}
        member={member}
        routing={routing}
        tab={tab}
        items={items}
        onTabChange={onTabChange}
      />
    )
  }
  if (drawn !== 'elenco') return numbers({ tab, items })
  return (
    <Roster place={place} routing={routing} tab={tab} items={items} onTabChange={onTabChange} />
  )
}
