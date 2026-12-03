import { Dialog } from '@base-ui/react/dialog'
import {
  attributeKey,
  displayName,
  type AttributeRef,
  type GroupId,
  type Player,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink, Maximize2, Minimize2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { Tooltip } from '@/components/ui/tooltip'
import { usePlayer, type GroupInsights } from '@/lib/data'
import { defaultFocus, focusParam, type CompareFocus } from './compare/focus'
import { ManoAMano } from './compare/mano-a-mano'
import { CompareIcon } from './compare-icon'
import { peekOver } from './peek-over'
import { MemberMenu } from './player-view/member-menu'
import { PlayerGames } from './player-view/player-games'
import { PlayerView } from './player-view/player-view'
import { type ProfileTab } from './player-view/profile-tab'
import { AttributeHistoryView } from './skill/attribute-history/attribute-history'
import { AttributeDetails, attributeKicker, attributeName } from './skill/attribute-info'
import { type MatchFilter } from './stats/match-history'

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

const cornerLink =
  'inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-muted'

/**
 * What is shown as a page of its own, for a link that keeps working when
 * shared or opened in a new tab: the player's page, or the comparison's.
 */
function PageLink({
  groupId,
  playerId,
  view,
}: {
  groupId: GroupId
  playerId: PlayerId
  view: PanelView
}) {
  const intl = useIntl()
  const label = intl.formatMessage({
    id: view.kind === 'compare' ? 'roster.panel.comparePage' : 'roster.panel.page',
  })
  const icon = <ExternalLink aria-hidden="true" className="size-4" />
  return (
    <Tooltip label={label}>
      {view.kind !== 'compare' ? (
        <Link
          to="/app/jogador/$playerId"
          params={{ playerId }}
          aria-label={label}
          data-testid="player-panel-page"
          className={cornerLink}
        >
          {icon}
        </Link>
      ) : (
        <Link
          to="/app/grupo/$groupId/comparar"
          params={{ groupId }}
          search={{ a: playerId, b: view.other, foco: focusParam(view.focus ?? defaultFocus) }}
          aria-label={label}
          data-testid="player-panel-compare-page"
          className={cornerLink}
        >
          {icon}
        </Link>
      )}
    </Tooltip>
  )
}

/** The player against someone chosen here or, beside the table, by clicking their row. */
function PanelCompare({
  groupId,
  insights,
  playerId,
  other,
  sessionId,
  onOtherChange,
  hint,
  focus,
  onFocusChange,
}: {
  groupId: GroupId
  insights: GroupInsights
  playerId: PlayerId
  other: PlayerId | undefined
  sessionId: SessionId | undefined
  onOtherChange: (other: PlayerId | undefined) => void
  /** Whether the table is in reach beside the panel. */
  hint: boolean
  focus: CompareFocus
  onFocusChange: (focus: CompareFocus) => void
}) {
  return (
    <ManoAMano
      groupId={groupId}
      insights={insights}
      a={playerId}
      b={other}
      onChange={(side, id) => {
        if (side === 'b') onOtherChange(id)
      }}
      place="panel"
      {...(sessionId === undefined ? {} : { sessionId })}
      hint={hint}
      focus={focus}
      onFocusChange={onFocusChange}
    />
  )
}

/**
 * A player beside a table of people, so the table stays in view while people are
 * looked at one after another. On a desktop it is a column at the right that
 * can be widened, or opened to the whole screen; on a phone there is no room
 * beside the table, so it opens to the whole screen at once. From the player
 * it goes on to a comparison with someone else, stacked over the player.
 */
export function PlayerPanel({
  groupId,
  insights,
  playerId,
  view,
  onViewChange,
  onClose,
  initialTab = 'geral',
  forceFull = false,
}: {
  groupId: GroupId
  insights: GroupInsights
  playerId: Player['id']
  view: PanelView
  onViewChange: (view: PanelView) => void
  onClose: () => void
  /** The profile tab it opens at: the statistics, from the statistics table. */
  initialTab?: ProfileTab
  /**
   * Over a table that is itself full screen, a column beside it would be
   * hidden behind it: the panel opens to the whole screen and stays so.
   */
  forceFull?: boolean
}) {
  const intl = useIntl()
  const split = useSplitView()
  const player = usePlayer(playerId)
  const [tab, setTab] = useState<ProfileTab>(initialTab)
  const [expanded, setExpanded] = useState(false)
  const full = expanded || forceFull || !split
  const canCollapse = split && !forceFull
  const compareButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  /*
   * Going on or back starts at the top and lands focus on the way back to
   * where it came from. Beside the table the panel is drawn anew for each view,
   * which scrolls it up and focuses its heading; going back, the compare
   * button is focused after that.
   */
  const shown = useRef(view.kind)
  useEffect(() => {
    if (shown.current === view.kind) return
    shown.current = view.kind
    scroller.current?.scrollTo({ top: 0 })
    if (view.kind === 'player') compareButton.current?.focus()
    else if (full) backButton.current?.focus()
  }, [view.kind, full])

  if (!player) return null
  const name = displayName(player)
  const comparing = view.kind === 'compare'
  /* A view stacked over the player: the way back replaces the compare button. */
  const stacked = view.kind !== 'player'
  const kicker =
    view.kind === 'attribute'
      ? attributeKicker(intl, view.attribute)
      : view.kind === 'history' || view.kind === 'games'
        ? name
        : intl.formatMessage({ id: comparing ? 'compare.title' : 'profile.title' })
  const title =
    view.kind === 'attribute'
      ? attributeName(intl, view.attribute)
      : view.kind === 'history'
        ? intl.formatMessage({ id: 'snapshot.history.title' })
        : view.kind === 'games'
          ? intl.formatMessage({ id: 'profile.games' })
          : name
  const backLabel = intl.formatMessage({ id: 'common.back' })

  function goBack() {
    onViewChange({ kind: 'player' })
  }

  const compare = stacked ? null : (
    <IconButton
      ref={compareButton}
      label={intl.formatMessage({ id: 'compare.with' }, { name })}
      data-testid="player-panel-compare"
      onClick={() => {
        onViewChange({ kind: 'compare', other: undefined })
      }}
    >
      <CompareIcon className="size-5" />
    </IconButton>
  )

  const body =
    view.kind === 'compare' ? (
      <PanelCompare
        groupId={groupId}
        insights={insights}
        playerId={player.id}
        other={view.other}
        sessionId={view.sessionId}
        onOtherChange={(other) => {
          onViewChange({ ...view, other })
        }}
        focus={view.focus ?? defaultFocus}
        onFocusChange={(focus) => {
          onViewChange({ ...view, focus })
        }}
        hint={!full}
      />
    ) : view.kind === 'attribute' ? (
      <AttributeDetails groupId={groupId} attribute={view.attribute} highlight={player.id} />
    ) : view.kind === 'history' ? (
      <AttributeHistoryView groupId={groupId} playerId={player.id} />
    ) : view.kind === 'games' ? (
      <PlayerGames
        groupId={groupId}
        insights={insights}
        playerId={player.id}
        filter={view.filter}
      />
    ) : (
      <PlayerView
        player={player}
        groupId={groupId}
        tab={tab}
        onTabChange={setTab}
        onAttributeInfo={(attribute) => {
          onViewChange({ kind: 'attribute', attribute })
        }}
        onAttributeHistory={() => {
          onViewChange({ kind: 'history' })
        }}
        onOpenGames={(filter) => {
          onViewChange({ kind: 'games', filter })
        }}
      />
    )

  if (full) {
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup
            {...peekOver}
            className="pt-safe pb-safe fixed inset-0 z-30 flex flex-col bg-surface text-text"
            data-testid="player-panel-full"
          >
            <div className="flex min-h-16 items-center gap-1 border-b border-border px-4 md:px-8">
              {stacked ? (
                <IconButton
                  ref={backButton}
                  label={backLabel}
                  className="-ml-2"
                  data-testid="player-panel-back"
                  onClick={goBack}
                >
                  <ArrowLeft aria-hidden="true" />
                </IconButton>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                  {kicker}
                </p>
                <Dialog.Title className="truncate text-lg font-semibold">{title}</Dialog.Title>
              </div>
              {compare}
              <PageLink groupId={groupId} playerId={player.id} view={view} />
              <MemberMenu groupId={groupId} player={player} onRemoved={onClose} />
              {canCollapse ? (
                <IconButton
                  label={intl.formatMessage({ id: 'roster.panel.collapse' })}
                  data-testid="player-panel-collapse"
                  onClick={() => {
                    setExpanded(false)
                  }}
                >
                  <Minimize2 aria-hidden="true" className="size-4" />
                </IconButton>
              ) : null}
              <IconButton
                label={intl.formatMessage({ id: 'common.close' })}
                data-testid="player-panel-close"
                onClick={onClose}
              >
                <X aria-hidden="true" />
              </IconButton>
            </div>
            <div
              ref={scroller}
              className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4 md:px-8 md:pb-6"
            >
              {body}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <SidePanel
      /* Each view is drawn anew: scrolled to the top, its heading focused. */
      key={view.kind === 'attribute' ? attributeKey(view.attribute) : view.kind}
      open
      onClose={onClose}
      title={title}
      kicker={kicker}
      labels={{
        close: intl.formatMessage({ id: 'common.close' }),
        resize: intl.formatMessage({ id: 'roster.panel.resize' }),
      }}
      {...(stacked ? { back: { label: backLabel, onBack: goBack } } : {})}
      actions={
        <>
          {compare}
          <PageLink groupId={groupId} playerId={player.id} view={view} />
          <MemberMenu groupId={groupId} player={player} onRemoved={onClose} />
          <IconButton
            label={intl.formatMessage({ id: 'roster.panel.expand' })}
            data-testid="player-panel-expand"
            onClick={() => {
              setExpanded(true)
            }}
          >
            <Maximize2 aria-hidden="true" className="size-4" />
          </IconButton>
        </>
      }
      testId="player-panel"
    >
      {body}
    </SidePanel>
  )
}
