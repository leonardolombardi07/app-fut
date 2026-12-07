import { type GroupId, type PlayerId, type SessionId } from '@repo/domain'
import { Link, useLocation } from '@tanstack/react-router'
import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useGroupInsights } from '@/lib/data'
import { PlayerPanel, opened, preloadPlayerPanel, type OpenPlayer } from './player-panel'
import { type ProfileTab } from './player-view/profile-tab'

/*
 * The shell hosts one panel for every screen; a screen that keeps its own
 * panel (the statistics, the squad) provides its own opener instead, so its
 * panel and its other side views stay one.
 */

export type PeekOptions = {
  tab?: ProfileTab
  /** Over something that fills the window, a column beside it would be hidden. */
  full?: boolean
  compareWith?: PlayerId
  /** That session's guests count too. */
  sessionId?: SessionId
}

export type Peek = (playerId: PlayerId, options?: PeekOptions) => void

const PeekContext = createContext<Peek | undefined>(undefined)

/** A function, so what it reads is only read while it is shown. */
export type SideRender = (close: () => void) => ReactNode

/**
 * `key` names what is shown, so opening the same thing again redraws it fresh
 * and opening something else replaces it.
 */
export type OpenSide = (key: string, render: SideRender) => void

const SideContext = createContext<OpenSide | undefined>(undefined)
const CloseSideContext = createContext<(() => void) | undefined>(undefined)

/** `undefined` outside the signed-in shell. */
export function useOpenSide(): OpenSide | undefined {
  return useContext(SideContext)
}

/**
 * Closes the shell's view or player, for a screen that opens something in a
 * column of its own, so the two never stack.
 */
export function useCloseSide(): (() => void) | undefined {
  return useContext(CloseSideContext)
}

/** A screen's own way to open a view, over the shell's. */
export function SideProvider({ open, children }: { open: OpenSide; children: ReactNode }) {
  return <SideContext value={open}>{children}</SideContext>
}

/** A screen's own way to open a player, over the shell's; with `side`, any view too. */
export function PeekProvider({
  peek,
  side,
  children,
}: {
  peek: Peek
  side?: OpenSide
  children: ReactNode
}) {
  const opened = <PeekContext value={peek}>{children}</PeekContext>
  return side === undefined ? opened : <SideContext value={side}>{opened}</SideContext>
}

const SideGroupContext = createContext<GroupId | undefined>(undefined)
const SideFullContext = createContext(false)

/** The screen owns the whole window (the board, the scoreboard): a view opens over it. */
export function useSideFull(): boolean {
  return useContext(SideFullContext)
}

/** The group the shell's panel reads: the one on screen, else the viewer's last. */
export function useSideGroupId(): GroupId | undefined {
  return useContext(SideGroupContext)
}

/** `undefined` where only the player's page can show them. */
export function usePeek(): Peek | undefined {
  return useContext(PeekContext)
}

/** A click that asks for a new tab or a download. */
function isModified(event: MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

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

/** A modified click still follows the link, so it opens in a new tab as asked. */
export function besideOnClick(open: (() => void) | undefined): (event: MouseEvent) => void {
  return function onClick(event) {
    if (open === undefined || isModified(event)) return
    event.preventDefault()
    open()
  }
}

/** A real link to their page, so it can be opened in a new tab, copied or shared. */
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
  /** A second way to the same player: a pointer target only, so keyboards and screen readers meet them once. */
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
      {...(peek === undefined ? {} : intentToPeek)}
    >
      {children}
    </Link>
  )
}

const intentToPeek = {
  onPointerEnter: preloadPlayerPanel,
  onFocus: preloadPlayerPanel,
  onTouchStart: preloadPlayerPanel,
}

type Shown = OpenPlayer & { tab: ProfileTab; full: boolean }

/**
 * The shell's panel. Going to another screen closes it. It holds one view
 * and, over it, a player: closing the player goes back to the view.
 */
export function PeekHost({
  groupId,
  full,
  children,
}: {
  /** None: no players. */
  groupId: GroupId | undefined
  full: boolean
  children: ReactNode
}) {
  const [shown, setShown] = useState<Shown>()
  const [side, setSide] = useState<{ key: string; render: SideRender }>()
  const pathname = useLocation({ select: (location) => location.pathname })
  useEffect(() => {
    setShown(undefined)
    setSide(undefined)
  }, [pathname])
  /*
   * Rows and avatars open players too, not only links, so the panel's code is
   * fetched once idle. No deadline: on a slow phone it waits rather than
   * compete with the screen.
   */
  useEffect(() => {
    let idle: number | undefined
    const timer = setTimeout(() => {
      /* Safari has no idle callback: the pause stands in for it. */
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(preloadPlayerPanel)
      else preloadPlayerPanel()
    }, 2000)
    return () => {
      clearTimeout(timer)
      if (idle !== undefined) cancelIdleCallback(idle)
    }
  }, [])

  function peek(playerId: PlayerId, options: PeekOptions = {}): void {
    const { compareWith, sessionId } = options
    const comparing: OpenPlayer | undefined =
      compareWith === undefined
        ? undefined
        : {
            playerId,
            view: {
              kind: 'compare',
              other: compareWith,
              ...(sessionId === undefined ? {} : { sessionId }),
            },
          }
    setShown((current) => ({
      ...(comparing ?? opened(current, playerId)),
      tab: options.tab ?? current?.tab ?? 'geral',
      full: options.full ?? false,
    }))
  }

  function openSide(key: string, render: SideRender): void {
    setShown(undefined)
    setSide({ key, render })
  }

  function closeSide(): void {
    setSide(undefined)
  }

  function closeAll(): void {
    setShown(undefined)
    setSide(undefined)
  }

  const player =
    groupId === undefined || shown === undefined ? null : (
      <OpenPeek
        groupId={groupId}
        shown={shown}
        full={full}
        onChange={setShown}
        onClose={() => {
          setShown(undefined)
        }}
      />
    )
  return (
    <SideContext value={openSide}>
      <CloseSideContext value={closeAll}>
        <SideGroupContext value={groupId}>
          <SideFullContext value={full}>
            <PeekContext value={groupId === undefined ? undefined : peek}>
              {children}
              {player ??
                (side === undefined ? null : (
                  <Fragment key={side.key}>{side.render(closeSide)}</Fragment>
                ))}
            </PeekContext>
          </SideFullContext>
        </SideGroupContext>
      </CloseSideContext>
    </SideContext>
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
