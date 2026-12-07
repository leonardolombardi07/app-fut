import { type ReactNode, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { Screen } from '../screen'
import { type PlayersPlace } from './scope'

/**
 * Around the tabs: the group's Jogadores is a screen of its own; a pelada's
 * and a championship's sit inside their hub. The views are measured on the
 * wrapper of the tabs and the side column together (see `useView`), so
 * opening a player never flips the list into the table.
 */
export function PlayersFrame({
  place,
  containerRef,
  actions,
  condensed,
  side,
  children,
}: {
  place: PlayersPlace
  containerRef: RefObject<HTMLDivElement | null>
  /** The screen header's tools; a hub has no room for them, so the views put theirs inline (`inlineActions`). */
  actions?: ReactNode
  /** What stands in the header once the tabs have scrolled away; only a screen of its own has one. */
  condensed?: ReactNode
  side?: ReactNode
  children: ReactNode
}) {
  const intl = useIntl()
  if (place.scope === 'group') {
    return (
      <div ref={containerRef} className="@container/views lg:flex lg:items-start">
        <div className="min-w-0 flex-1">
          <Screen
            group={place.group}
            title={intl.formatMessage({ id: 'roster.title' })}
            {...(actions === undefined ? {} : { actions })}
            {...(condensed === undefined ? {} : { condensed })}
          >
            {children}
          </Screen>
        </div>
        {side}
      </div>
    )
  }
  /* It opens with its tabs: a hub puts them right under its header on a phone. */
  return (
    <div
      ref={containerRef}
      className="@container/views lg:flex lg:items-start lg:gap-6"
      data-testid="scoped-players"
      data-lead=""
    >
      <div className="min-w-0 flex-1">{children}</div>
      {side}
    </div>
  )
}

/**
 * Whether the views put the phone's header tools in their own toolbar: a hub's
 * header keeps its row for the pelada's or the championship's own tools.
 */
export function inlineActions(place: PlayersPlace): boolean {
  return place.scope !== 'group'
}
