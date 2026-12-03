import { type GroupId, type PlayerId } from '@repo/domain'
import { Link, useLocation } from '@tanstack/react-router'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useGroupInsights } from '@/lib/data'
import { PlayerPanel, opened, type OpenPlayer } from './player-panel'
import { type ProfileTab } from './player-view/profile-tab'

/*
 * A player is looked at beside the screen, not on a page of their own: the
 * screen stays in view and people can be opened one after another. The app's
 * shell hosts one panel for every screen; a screen that keeps its own panel
 * (the statistics, the squad) provides its own opener instead, so its panel
 * and its other side views stay one.
 */

export type PeekOptions = {
  /** The profile tab it opens at, e.g. the statistics from a ranking. */
  tab?: ProfileTab
  /**
   * Over something that fills the window (a table in full screen, a sheet), a
   * column beside the screen would be hidden: the player opens to the whole screen.
   */
  full?: boolean
}

/** Opens a player beside the screen. */
export type Peek = (playerId: PlayerId, options?: PeekOptions) => void

const PeekContext = createContext<Peek | undefined>(undefined)

/** A screen's own way to open a player, over the shell's. */
export function PeekProvider({ peek, children }: { peek: Peek; children: ReactNode }) {
  return <PeekContext value={peek}>{children}</PeekContext>
}

/** How to open a player here, or `undefined` where only the player's page can show them. */
export function usePeek(): Peek | undefined {
  return useContext(PeekContext)
}

/** A click that asks for something else than following the link here: a new tab, a download. */
function isModified(event: MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

/**
 * A click handler for a link to a player's page that opens them beside the
 * screen instead, when it can and the click asks for nothing else.
 */
export function peekOnClick(
  peek: Peek | undefined,
  playerId: PlayerId,
  options: PeekOptions = {},
): (event: MouseEvent) => void {
  return function onClick(event) {
    if (peek === undefined || isModified(event)) return
    const layer = event.currentTarget.closest('[role="dialog"]')
    if (layer !== null && !layer.hasAttribute('data-peek-over')) return
    event.preventDefault()
    peek(playerId, layer === null ? options : { ...options, full: true })
  }
}

/**
 * A link to a player that opens them beside the screen. It stays a real link
 * to their page, so it can be opened in a new tab, copied or shared.
 */
export function PlayerLink({
  playerId,
  tab,
  className,
  children,
  testId,
  label,
  redundant = false,
}: {
  playerId: PlayerId
  tab?: ProfileTab
  className?: string
  children: ReactNode
  testId?: string
  /** Only when the content has no text of its own to name the link. */
  label?: string
  /**
   * A second way to the same player beside a link with their name, such as
   * their photo: a pointer target only, so keyboards and screen readers meet
   * the player once.
   */
  redundant?: boolean
}) {
  const peek = usePeek()
  return (
    <Link
      tabIndex={redundant ? -1 : undefined}
      aria-hidden={redundant ? true : undefined}
      to="/app/jogador/$playerId"
      params={{ playerId }}
      search={tab === undefined ? {} : { aba: tab }}
      className={className}
      data-testid={testId}
      aria-label={label}
      onClick={peekOnClick(peek, playerId, tab === undefined ? {} : { tab })}
    >
      {children}
    </Link>
  )
}

type Shown = OpenPlayer & { tab: ProfileTab; full: boolean }

/**
 * The shell's panel. Beside the screen on a desktop; over it on a phone, or
 * on a screen that owns the whole window (`full`), where there is no column
 * to share. Going to another screen closes it.
 */
export function PeekHost({
  groupId,
  full,
  children,
}: {
  /** Whose view of the player: the group on screen, else the viewer's. None: no panel. */
  groupId: GroupId | undefined
  full: boolean
  children: ReactNode
}) {
  const [shown, setShown] = useState<Shown>()
  const { pathname } = useLocation()
  useEffect(() => {
    setShown(undefined)
  }, [pathname])

  function peek(playerId: PlayerId, options: PeekOptions = {}): void {
    setShown((current) => ({
      ...opened(current, playerId),
      tab: options.tab ?? current?.tab ?? 'geral',
      full: options.full ?? false,
    }))
  }

  if (groupId === undefined) return children
  return (
    <PeekContext value={peek}>
      {children}
      {shown === undefined ? null : (
        <OpenPeek
          groupId={groupId}
          shown={shown}
          full={full}
          onChange={setShown}
          onClose={() => {
            setShown(undefined)
          }}
        />
      )}
    </PeekContext>
  )
}

/** Only while a player is open does the shell read the group's history for them. */
function OpenPeek({
  groupId,
  shown,
  full,
  onChange,
  onClose,
}: {
  groupId: GroupId
  shown: Shown
  full: boolean
  onChange: (shown: Shown) => void
  onClose: () => void
}) {
  const insights = useGroupInsights(groupId)
  return (
    <PlayerPanel
      key={`${shown.playerId}:${shown.tab}`}
      groupId={groupId}
      insights={insights}
      playerId={shown.playerId}
      view={shown.view}
      onViewChange={(view) => {
        onChange({ ...shown, view })
      }}
      onClose={onClose}
      initialTab={shown.tab}
      forceFull={full || shown.full}
    />
  )
}
