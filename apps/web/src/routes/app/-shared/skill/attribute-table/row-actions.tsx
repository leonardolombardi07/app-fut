import { displayName, type Membership, type Player } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  Eye,
  HeartHandshake,
  MessageSquareHeart,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  UserMinus,
  UserPen,
  type LucideIcon,
} from 'lucide-react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { type TableMeta } from './columns'

/** One thing the viewer may do about a player from a row. */
export type RowAction = {
  key: string
  icon: LucideIcon
  label: MessageKey
  testId: string
  run: () => void
}

/**
 * What the viewer may do about a row's player, decided once for the table's
 * menu and the list's sheet alike:
 * - `edit`: an organizer with the scores to type (`editable`) and a member to
 *   change: the scores, playstyles, the player, ties and review, and apart,
 *   taking them out of the group;
 * - `review`: reading the scores and reviewing the player;
 * - `read`: only reading the scores.
 */
export type RowActions = {
  kind: 'edit' | 'review' | 'read'
  actions: readonly RowAction[]
  /** Taking the member out of the group, kept apart as it cannot be undone from here. */
  remove: RowAction | undefined
}

export function rowActionsOf(
  meta: TableMeta,
  player: Player,
  membership: Membership | undefined,
): RowActions {
  const id = player.id
  const review: RowAction | undefined =
    meta.mayReview?.(id) === true && meta.reviewPlayer
      ? {
          key: 'review',
          icon: MessageSquareHeart,
          label: 'review.action.review',
          testId: `review-${id}`,
          run: () => {
            meta.reviewPlayer?.(id)
          },
        }
      : undefined
  if (meta.editable && membership) {
    const ties: RowAction | undefined = meta.editTies
      ? {
          key: 'ties',
          icon: HeartHandshake,
          label: 'board.ties',
          testId: `ties-${id}`,
          run: () => {
            meta.editTies?.(id)
          },
        }
      : undefined
    return {
      kind: 'edit',
      actions: [
        {
          key: 'attributes',
          icon: SlidersHorizontal,
          label: 'attribute.table.editAttributes',
          testId: `attributes-${id}`,
          run: () => {
            meta.editAttributes(id)
          },
        },
        {
          key: 'playstyles',
          icon: Sparkles,
          label: 'attribute.table.editPlaystyles',
          testId: `playstyles-${id}`,
          run: () => {
            meta.editPlaystyles(id)
          },
        },
        {
          key: 'player',
          icon: UserPen,
          label: 'attribute.table.editPlayer',
          testId: `player-edit-${id}`,
          run: () => {
            meta.editPlayer(id)
          },
        },
        ...(ties ? [ties] : []),
        ...(review ? [review] : []),
      ],
      remove:
        meta.removeMember && meta.viewerId !== id
          ? {
              key: 'remove',
              icon: UserMinus,
              label: 'member.remove',
              testId: `player-remove-${id}`,
              run: () => {
                meta.removeMember?.(id)
              },
            }
          : undefined,
    }
  }
  const details: RowAction = {
    key: 'attributes',
    icon: Eye,
    label: review ? 'review.menu.details' : 'attribute.table.openDetails',
    testId: `attributes-${id}`,
    run: () => {
      meta.editAttributes(id)
    },
  }
  return review
    ? { kind: 'review', actions: [details, review], remove: undefined }
    : { kind: 'read', actions: [details], remove: undefined }
}

/**
 * A row's way into what can be done about its player: a menu when there is
 * more than one thing (a pencil for an organizer, "..." for a reviewer), else
 * the one button that shows the scores.
 */
export function RowMenu({
  meta,
  player,
  membership,
  className = 'size-11 text-text-muted md:size-8',
}: {
  meta: TableMeta
  player: Player
  membership: Membership | undefined
  className?: string
}) {
  const intl = useIntl()
  const name = displayName(player)
  const { kind, actions, remove } = rowActionsOf(meta, player, membership)
  const [only] = actions
  if (kind === 'read' && only) {
    return (
      <IconButton
        label={intl.formatMessage({ id: 'attribute.table.openDetails' }, { player: name })}
        data-testid={only.testId}
        className={className}
        onClick={only.run}
      >
        <Eye aria-hidden="true" className="size-3.5" />
      </IconButton>
    )
  }
  return (
    <Menu
      align="start"
      openOnHover
      trigger={
        <IconButton
          label={intl.formatMessage(
            { id: kind === 'edit' ? 'attribute.table.openEditor' : 'review.menu.open' },
            { player: name },
          )}
          tooltip={false}
          data-testid={kind === 'edit' ? `edit-menu-${player.id}` : `row-menu-${player.id}`}
          className={className}
        >
          {kind === 'edit' ? (
            <Pencil aria-hidden="true" className="size-3.5" />
          ) : (
            <MoreHorizontal aria-hidden="true" className="size-3.5" />
          )}
        </IconButton>
      }
    >
      <MenuGroup heading={name}>
        {actions.map((action) => (
          <MenuItem
            key={action.key}
            icon={<action.icon className="size-4" />}
            testId={action.testId}
            onSelect={action.run}
          >
            {intl.formatMessage({ id: action.label }, { player: name })}
          </MenuItem>
        ))}
      </MenuGroup>
      {remove ? (
        <MenuItem
          tone="danger"
          icon={<remove.icon className="size-4" />}
          testId={remove.testId}
          onSelect={remove.run}
        >
          {intl.formatMessage({ id: remove.label })}
        </MenuItem>
      ) : null}
    </Menu>
  )
}
