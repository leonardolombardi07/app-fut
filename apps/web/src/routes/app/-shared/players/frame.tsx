import { type ReactNode, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { Screen } from '../screen'
import { MetricScopeContext } from '../stats/metric-scope'
import { type PlayersPlace } from './scope'

/**
 * The views are measured on the wrapper of the tabs and the side column
 * together (see `useView`), so opening a player never flips the list into the
 * table.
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
  /** A hub has no room for them, so the views put theirs inline (`inlineActions`). */
  actions?: ReactNode
  /** Only a screen of its own has one. */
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
  /*
   * It opens with its tabs: a hub puts them right under its header on a phone.
   * Its statistics count one pelada or one championship, so the metrics that
   * count days, peladas or titles leave its lists, tables and duels.
   */
  return (
    <MetricScopeContext value={place.scope}>
      <div
        ref={containerRef}
        className="@container/views lg:flex lg:items-start lg:gap-6"
        data-testid="scoped-players"
        data-lead=""
      >
        <div className="min-w-0 flex-1">{children}</div>
        {side}
      </div>
    </MetricScopeContext>
  )
}

/** A hub's header keeps its row for the pelada's or the championship's own tools. */
export function inlineActions(place: PlayersPlace): boolean {
  return place.scope !== 'group'
}
