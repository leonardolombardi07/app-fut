import { useDeferredValue, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { type TabItem } from '@/components/ui/tabs'
import { AffinityScreen } from './affinity/screen'
import { viewOf } from './numbers'
import { Roster } from './roster'
import { type PlayersPlace, type PlayersRouting } from './scope'
import { type PlayersTab } from './search'
import { tabItems, tabOf } from './tab-items'

/**
 * Jogadores in any scope (C16.19): the people, their numbers, and for who
 * may see ties their affinity, one row of tabs. The three are separate
 * components, so the roster never pays for the numbers' computing and a scope
 * with no game yet still has its people and its affinity. The view a press
 * asks for is drawn in the background while the one before stays
 * (`useDeferredValue`), as the numbers' own tabs do. The numbers come from
 * the route (`numbers`), which knows what its scope counts.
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
  /* Affinity is the organizers': anyone else asking for it lands on the people. */
  const asked = tabOf(aba)
  const tab: PlayersTab = asked === 'afinidade' && !seesTies ? 'elenco' : asked
  const drawn = useDeferredValue(tab)
  const items = tabItems(intl, seesTies)
  function onTabChange(next: PlayersTab): void {
    /* The numbers' filters stay in the address, for the way back to them; affinity's go with it. */
    routing.onSearch({
      aba: next === 'elenco' ? undefined : next,
      vista: viewOf(aba, vista),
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
