import { displayName, type AttributeRef, type PlayerId, type SessionId } from '@repo/domain'
import { Suspense, type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { usePlayer } from '@/lib/data'
import { onDemand } from '@/lib/on-demand'
import { type CompareFocus } from './compare/focus'
import { type MatchFilter } from './stats/match-history'

/*
 * The panel is opened from every screen through the shell, but is drawn only
 * once someone is pressed: its profile, comparison, charts and share poster
 * load on demand (about a quarter of a megabyte), not with the first screen.
 * What is light stays here: the view it shows and how a press changes it.
 */

/**
 * What the panel shows: the player, or stacked over the player with a way
 * back, the player against someone else or everything about one attribute.
 */
export type PanelView =
  | { kind: 'player' }
  | {
      kind: 'compare'
      other: PlayerId | undefined
      /** Opened from a session: its guests can be compared too, and come first. */
      sessionId?: SessionId
      /** What is compared; without it, both. Kept while other rows are pressed. */
      focus?: CompareFocus
    }
  | { kind: 'attribute'; attribute: AttributeRef }
  /** Every save of the player's attributes, charted, against others if asked. */
  | { kind: 'history' }
  | { kind: 'games'; filter: MatchFilter }

/** The player shown beside a table, and what of them. */
export type OpenPlayer = { playerId: PlayerId; view: PanelView }

/**
 * A row pressed while the panel compares puts that player on the other side,
 * so people can be held up against one after another without leaving the
 * table. Otherwise it opens the player.
 */
export function opened(current: OpenPlayer | undefined, playerId: PlayerId): OpenPlayer {
  if (current?.view.kind !== 'compare') return { playerId, view: { kind: 'player' } }
  if (playerId === current.playerId) return current
  return { playerId: current.playerId, view: { ...current.view, other: playerId } }
}

const panel = onDemand(() => import('./player-panel/panel').then((module) => module.Panel))
const Panel = panel.Component

/**
 * Fetches the panel's code ahead of a press: on the intent of a link to a
 * player, or once a screen that lists people is idle. Safe to call often.
 */
export const preloadPlayerPanel = panel.preload

type PlayerPanelProps = ComponentProps<typeof Panel>

/**
 * A player beside a table of people, so the table stays in view while people are
 * looked at one after another. On a desktop it is a column at the right that
 * can be widened, or opened to the whole screen; on a phone there is no room
 * beside the table, so it opens to the whole screen at once. From the player
 * it goes on to a comparison with someone else, stacked over the player.
 */
export function PlayerPanel(props: PlayerPanelProps) {
  return (
    <Suspense fallback={<Placeholder {...props} />}>
      <Panel {...props} />
    </Suspense>
  )
}

/**
 * While its code arrives, a column beside the screen takes its place at once,
 * named for the player, so the screen narrows once and not twice. Over the
 * screen (a phone, a full-screen table) nothing moves, so nothing is drawn.
 */
function Placeholder({ playerId, onClose, forceFull = false }: PlayerPanelProps) {
  const intl = useIntl()
  const split = useSplitView()
  const player = usePlayer(playerId)
  if (!split || forceFull || !player) return null
  return (
    <SidePanel
      open
      onClose={onClose}
      title={displayName(player)}
      labels={{
        close: intl.formatMessage({ id: 'common.close' }),
        resize: intl.formatMessage({ id: 'roster.panel.resize' }),
      }}
      testId="player-panel-loading"
    >
      {null}
    </SidePanel>
  )
}
