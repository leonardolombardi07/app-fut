import { type GroupId, type SessionId, type SlotRole } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import { type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu } from '@/components/ui/menu'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { CompareIcon } from '../compare-icon'
import { type SquadPlayer } from '../use-squad'
import { type Relation } from './board-state'
import { type CardMark } from './board-status'
import { cardSize, useCardDisplay } from './card-display'
import { RelationMark } from './relation-mark'
import { PlayerAvatar } from '../player-avatar'

export type CardFacts = {
  person: SquadPlayer
  /** Where they play in this team. Absent on a bench and while waiting. */
  role: SlotRole | undefined
  benched: boolean
  /** In more than one team. */
  shared: boolean
  relation: Relation
  /** What the board's owner says about them now. Absent on a board with nothing going on. */
  mark?: CardMark | undefined
}

/**
 * What a card shows, also used as the ghost that follows the pointer. Which
 * parts show is this person's choice (`useCardDisplay`).
 */
export function CardFace({ person, role, benched, shared, relation, mark }: CardFacts) {
  const format = useFormat()
  const display = useCardDisplay()
  const { details } = cardSize(display)
  const games = display.games ? mark?.games : undefined
  /* Where they are and how much they played are said even with the notes off: they are the day, not the card. */
  const status =
    mark?.lent === undefined && games === undefined ? null : (
      <span
        className="flex min-w-0 shrink-0 gap-1.5 text-xs text-text-muted"
        data-testid="card-mark"
      >
        {mark?.lent === undefined ? null : <span className="font-semibold">{mark.lent}</span>}
        {games === undefined ? null : <span className="tabular-nums">{games}</span>}
      </span>
    )
  return (
    <span
      className={cn(
        'flex h-full min-w-0 flex-col p-2',
        details ? 'justify-between' : 'justify-center',
      )}
    >
      <span className={cn('flex min-w-0 items-center gap-2 pr-17', display.photo ? 'h-8' : 'h-6')}>
        {mark?.turn === undefined ? null : (
          <span
            className="w-4 shrink-0 text-right text-xs font-semibold text-text-muted tabular-nums"
            data-testid="card-turn"
          >
            {mark.turn}
          </span>
        )}
        {display.photo ? (
          <PlayerAvatar player={person.player} size="sm" shape="square" zoomable={false} />
        ) : null}
        <span className="truncate text-sm font-semibold">{person.name}</span>
        {/* With one row, the mark of who is in hand sits by the name. */}
        {details ? null : status}
        {details ? null : <RelationMark relation={relation} />}
      </span>
      {details ? (
        <span className="flex min-w-0 items-center gap-1.5">
          {display.position === 'none' ? null : (
            <span className="rounded-full bg-position px-2 text-xs leading-5 font-bold text-on-position">
              {role === undefined || display.position === 'main' ? (
                <FormattedMessage id={`position.short.${person.position ?? 'none'}`} />
              ) : (
                <FormattedMessage id={`slot.${role}`} />
              )}
            </span>
          )}
          {display.score ? (
            <span
              className={cn(
                'inline-flex h-6 min-w-8 items-center justify-center rounded-md px-1 text-sm font-bold',
                person.score === null
                  ? 'border border-dashed border-border'
                  : 'bg-linear-to-br from-rating-from to-rating-to text-on-rating',
              )}
            >
              <span className="sr-only">
                <FormattedMessage id={person.score === null ? 'skill.unknown' : 'skill.score'} />
                {space}
              </span>
              <span aria-hidden={person.score === null || undefined}>
                {format.score(person.score)}
              </span>
            </span>
          ) : null}
          {display.notes ? (
            <span className="flex min-w-0 gap-1.5 truncate text-xs text-text-muted">
              {benched ? <FormattedMessage id="board.bench" /> : null}
              {person.available ? null : <FormattedMessage id="board.notHere" />}
              {shared ? <FormattedMessage id="board.shared" /> : null}
            </span>
          ) : null}
          {status}
          <span className="ml-auto">
            <RelationMark relation={relation} />
          </span>
        </span>
      ) : null}
    </span>
  )
}

const cardClass = 'rounded-xl border border-border bg-surface text-text shadow-xs'

export function CardGhost(facts: CardFacts) {
  const size = cardSize(useCardDisplay())
  return (
    <div className={cn(cardClass, size.height, size.ghost, 'shadow-xl')}>
      <CardFace {...facts} />
    </div>
  )
}

/** Where the card would land, as tall as the cards. */
export function CardShadow() {
  const size = cardSize(useCardDisplay())
  return (
    <span
      aria-hidden="true"
      data-testid="drop-shadow"
      className={cn('block shrink-0 rounded-xl bg-drop', size.height)}
    />
  )
}

/**
 * One player on the board. The whole card drags; a click opens the player.
 * Comparing and the menu are its two buttons.
 */
export function PlayerCard({
  facts,
  testId,
  compare,
  menu,
  draggable,
  onOpen,
  onPress,
}: {
  facts: CardFacts
  testId: string
  compare: { groupId: GroupId; sessionId: SessionId | undefined }
  menu: ReactNode
  draggable: boolean
  onOpen: () => void
  onPress: (event: ReactPointerEvent<HTMLElement>) => void
}) {
  const intl = useIntl()
  const { person } = facts
  const size = cardSize(useCardDisplay())
  const compareLabel = intl.formatMessage({ id: 'compare.with' }, { name: person.name })
  return (
    <div
      onPointerDown={draggable ? onPress : undefined}
      onDragStart={(event) => {
        /* The browser's own drag of a link would take over the pointer. */
        event.preventDefault()
      }}
      className={cn(
        cardClass,
        size.height,
        'group drag-source relative',
        draggable && 'cursor-grab',
        !person.available && 'border-dashed',
        /* Lent out: still of this team, but not here to be counted on now. */
        facts.mark?.lent !== undefined && 'opacity-60',
      )}
    >
      <button
        type="button"
        data-testid={testId}
        className={cn('block size-full rounded-xl text-left', draggable && 'cursor-grab')}
        onClick={onOpen}
      >
        <CardFace {...facts} />
      </button>
      <span
        data-no-drag
        className={cn('absolute right-1 flex', size.details ? 'top-1' : 'top-1/2 -translate-y-1/2')}
      >
        <Tooltip label={compareLabel}>
          <Link
            to="/app/grupo/$groupId/comparar"
            params={{ groupId: compare.groupId }}
            search={{
              a: person.id,
              ...(compare.sessionId === undefined ? {} : { sessao: compare.sessionId }),
            }}
            aria-label={compareLabel}
            data-testid={`card-compare-${person.id}`}
            className={cn(
              'inline-flex size-9 items-center justify-center rounded-full hover:bg-surface-muted',
              'pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100',
            )}
          >
            <CompareIcon className="size-7" />
          </Link>
        </Tooltip>
        <Menu
          trigger={
            <IconButton
              label={intl.formatMessage({ id: 'board.card.menu' }, { name: person.name })}
              data-testid={`card-menu-${person.id}`}
              className="size-9"
            >
              <Ellipsis aria-hidden="true" className="size-5" />
            </IconButton>
          }
        >
          {menu}
        </Menu>
      </span>
    </div>
  )
}
