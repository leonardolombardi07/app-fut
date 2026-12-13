import {
  displayName,
  type AttributeRef,
  type PlayerId,
  type SessionId,
  type SubjectKey,
} from '@repo/domain'
import { Suspense, type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { usePlayer } from '@/lib/data'
import { onDemand } from '@/lib/on-demand'
import { type CompareFocus } from './compare/focus'
import { type MatchFilter } from './stats/match-history'

/*
 * The panel's body loads on demand (about a quarter of a megabyte), not with
 * the first screen. What is light stays here.
 */

export type PanelView =
  | { kind: 'player' }
  | {
      kind: 'compare'
      other: PlayerId | undefined
      /** Opened from a session: its guests can be compared too, and come first. */
      sessionId?: SessionId
      /** Without it, both. Kept while other rows are pressed. */
      focus?: CompareFocus
    }
  | { kind: 'attribute'; attribute: AttributeRef }
  | { kind: 'history' }
  | { kind: 'games'; filter: MatchFilter }

export type OpenPlayer = { playerId: PlayerId; view: PanelView }

/** A row pressed while the panel compares puts that player on the other side. */
export function opened(current: OpenPlayer | undefined, playerId: PlayerId): OpenPlayer {
  if (current?.view.kind !== 'compare') return { playerId, view: { kind: 'player' } }
  if (playerId === current.playerId) return current
  return { playerId: current.playerId, view: { ...current.view, other: playerId } }
}

const panel = onDemand(() => import('./player-panel/panel').then((module) => module.Panel))
const Panel = panel.Component

/** Fetches the panel's code ahead of a press. Safe to call often. */
export const preloadPlayerPanel = panel.preload

const noKeys: readonly SubjectKey[] = []

type PlayerPanelProps = ComponentProps<typeof Panel>

export function PlayerPanel(props: PlayerPanelProps) {
  return (
    <Suspense fallback={<Placeholder {...props} />}>
      <Panel {...props} />
    </Suspense>
  )
}

/**
 * While its code arrives, a column takes its place at once, so the screen
 * narrows once and not twice. Over the screen nothing moves, so nothing is
 * drawn.
 */
function Placeholder({ playerId, onClose, forceFull = false }: PlayerPanelProps) {
  const intl = useIntl()
  const split = useSplitView()
  /* A fallback never waits: it shows the player only if their rows are already here. */
  const player = usePlayer(playerId, noKeys)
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
