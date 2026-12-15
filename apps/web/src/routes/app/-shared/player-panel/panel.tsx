import {
  attributeKey,
  displayName,
  type GroupId,
  type Player,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { useSplitView } from '@/components/ui/side-panel'
import { Loading } from '@/components/ui/skeleton'
import { Tooltip } from '@/components/ui/tooltip'
import { coreSubject, useGroupForm, usePlayer } from '@/lib/data'
import { defaultFocus, focusParam, type CompareFocus } from '../compare/focus'
import { ManoAMano } from '../compare/mano-a-mano'
import { CompareIcon } from '../compare-icon'
import { MemberMenu } from '../player-view/member-menu'
import { PlayerGames } from '../player-view/player-games'
import { PlayerView } from '../player-view/player-view'
import { PlayerViewSkeleton } from '../player-view/player-view-skeleton'
import { type ProfileTab } from '../player-view/profile-tab'
import { AttributeHistoryView } from '../skill/attribute-history/attribute-history'
import { AttributeDetails, attributeKicker, attributeName } from '../skill/attribute-info'
import { type PanelView } from '../player-panel'
import { PlayerFrame } from './frame'

const cornerLink =
  'inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-muted'

/** A link that keeps working when shared or opened in a new tab. */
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

function PanelCompare({
  groupId,
  playerId,
  other,
  sessionId,
  onOtherChange,
  hint,
  focus,
  onFocusChange,
}: {
  groupId: GroupId
  playerId: PlayerId
  other: PlayerId | undefined
  sessionId: SessionId | undefined
  onOtherChange: (other: PlayerId | undefined) => void
  /** The table is in reach beside the panel. */
  hint: boolean
  focus: CompareFocus
  onFocusChange: (focus: CompareFocus) => void
}) {
  /* Read here, so a screen that opens the panel need not read the group's form for it. */
  const insights = useGroupForm(groupId)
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

/** The body of `PlayerPanel` (`../player-panel.tsx`), loaded on demand. */
export function Panel({
  groupId,
  playerId,
  view,
  onViewChange,
  onClose,
  initialTab = 'geral',
  forceFull = false,
}: {
  groupId: GroupId
  playerId: Player['id']
  view: PanelView
  onViewChange: (view: PanelView) => void
  onClose: () => void
  initialTab?: ProfileTab
  /** Over a table that is itself full screen, a column beside it would be hidden. */
  forceFull?: boolean
}) {
  const intl = useIntl()
  const split = useSplitView()
  const player = usePlayer(playerId, [coreSubject(groupId)])
  const [tab, setTab] = useState<ProfileTab>(initialTab)
  const [expanded, setExpanded] = useState(false)
  const full = expanded || forceFull || !split
  const canCollapse = split && !forceFull
  const compareButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  /*
   * Going on or back starts at the top and lands focus on the way back. Beside
   * the table the panel is drawn anew for each view; going back, the compare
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
  /* The way back replaces the compare button. */
  const stacked = view.kind !== 'player'
  const kicker =
    view.kind === 'attribute'
      ? attributeKicker(intl, view.attribute)
      : view.kind === 'history' || view.kind === 'games'
        ? name
        : comparing
          ? intl.formatMessage({ id: 'compare.title' })
          : /* The player's name alone: no "Perfil" above it. */
            undefined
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
      <PlayerGames groupId={groupId} playerId={player.id} filter={view.filter} />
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

  return (
    <PlayerFrame
      full={full}
      frameKey={view.kind === 'attribute' ? attributeKey(view.attribute) : view.kind}
      title={title}
      kicker={kicker}
      back={stacked ? { label: backLabel, onBack: goBack, ref: backButton } : undefined}
      actions={
        <>
          {compare}
          <PageLink groupId={groupId} playerId={player.id} view={view} />
          <MemberMenu groupId={groupId} player={player} onRemoved={onClose} />
        </>
      }
      onExpand={
        full
          ? undefined
          : () => {
              setExpanded(true)
            }
      }
      onCollapse={
        full && canCollapse
          ? () => {
              setExpanded(false)
            }
          : undefined
      }
      onClose={onClose}
      scroller={scroller}
      testId="player-panel"
    >
      {/* Its reads wait inside the frame: a tab, a view or another player never takes the frame away. */}
      <Suspense
        fallback={
          <Loading>{view.kind === 'player' ? <PlayerViewSkeleton /> : undefined}</Loading>
        }
      >
        {body}
      </Suspense>
    </PlayerFrame>
  )
}
