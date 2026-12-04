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
import { useCardDisplay } from './card-display'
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
}

/**
 * What a card shows, also used as the ghost that follows the pointer. Which
 * parts show is this person's choice (`useCardDisplay`).
 */
export function CardFace({ person, role, benched, shared, relation }: CardFacts) {
  const format = useFormat()
  const display = useCardDisplay()
  return (
    <span className="flex h-full min-w-0 flex-col justify-between p-2">
      <span className="flex h-8 min-w-0 items-center gap-2 pr-17">
        {display.photo ? (
          <PlayerAvatar player={person.player} size="sm" shape="square" zoomable={false} />
        ) : null}
        <span className="truncate text-sm font-semibold">{person.name}</span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        {display.position === 'none' ? null : (
          <span className="rounded-full bg-position px-2 text-xs leading-5 font-bold text-on-position">
            {role === undefined || display.position === 'main' ? (
              <FormattedMessage id={`position.short.${person.position}`} />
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
        <span className="ml-auto">
          <RelationMark relation={relation} />
        </span>
      </span>
    </span>
  )
}

const cardClass = 'h-20 rounded-xl border border-border bg-surface text-text shadow-xs'

export function CardGhost(facts: CardFacts) {
  return (
    <div className={cn(cardClass, 'w-67 shadow-xl')}>
      <CardFace {...facts} />
    </div>
  )
}

/** Where the card would land. */
export function CardShadow() {
  return (
    <span
      aria-hidden="true"
      data-testid="drop-shadow"
      className="block h-20 shrink-0 rounded-xl bg-drop"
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
        'group drag-source relative',
        draggable && 'cursor-grab',
        !person.available && 'border-dashed',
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
      <span data-no-drag className="absolute top-1 right-1 flex">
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
