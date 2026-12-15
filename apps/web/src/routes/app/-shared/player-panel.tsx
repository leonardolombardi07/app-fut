import {
  displayName,
  type AttributeRef,
  type PlayerId,
  type SessionId,
  type SubjectKey,
} from '@repo/domain'
import { Suspense, type ComponentProps } from 'react'
import { useSplitView } from '@/components/ui/side-panel'
import { Loading } from '@/components/ui/skeleton'
import { usePlayer } from '@/lib/data'
import { onDemand } from '@/lib/on-demand'
import { type CompareFocus } from './compare/focus'
import { PlayerFrame } from './player-panel/frame'
import { PlayerViewSkeleton } from './player-view/player-view-skeleton'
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
 * While its code arrives, the same frame takes its place at once, beside the
 * screen or over it, with the player's outline inside: a press is answered
 * before anything has loaded.
 */
function Placeholder({ playerId, onClose, forceFull = false }: PlayerPanelProps) {
  const split = useSplitView()
  /* A fallback never waits: it names the player only if their row is already here. */
  const player = usePlayer(playerId, noKeys)
  return (
    <PlayerFrame
      full={forceFull || !split}
      title={player === undefined ? undefined : displayName(player)}
      onClose={onClose}
      testId="player-panel-loading"
    >
      <Loading>
        <PlayerViewSkeleton />
      </Loading>
    </PlayerFrame>
  )
}
