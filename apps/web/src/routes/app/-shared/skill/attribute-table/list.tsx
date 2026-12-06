import { AttributeGroup, displayName, type Membership, type Player } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type Row, type SortingState } from '@tanstack/react-table'
import { ArrowDownUp, ChevronDown } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { colon, dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../../player-avatar'
import { ScoreChange } from '../score-change'
import {
  labelOf,
  Rank,
  type ColumnInfo,
  type Features,
  type TableMeta,
  type TableRow,
} from './columns'
import { scoreColumnOf } from './filters'
import { RowMenu, rowActionsOf } from './row-actions'

/*
 * The table's people as a list, what the group's "Ranking geral" was: one
 * line a player, a face, a name and a big number, in the table's own order,
 * with its own search and filters. The rows come from the same TanStack table,
 * so switching views keeps everything.
 */

/** What the list can be put in order by, with no column headers to press. */
const orders: readonly { id: string; info: ColumnInfo }[] = [
  { id: 'overall', info: { kind: 'overall' } },
  ...AttributeGroup.options.map((group) => ({
    id: group,
    info: { kind: 'group', group } satisfies ColumnInfo,
  })),
  { id: 'player', info: { kind: 'player' } },
]

/**
 * The list's order, as the table's first sort: scores best first, names A to
 * Z. An order the table set from a column the list does not offer (age, say)
 * still shows its name.
 */
export function SortMenu({
  sorting,
  onSortingChange,
  labelOfColumn,
}: {
  sorting: SortingState
  onSortingChange: (sorting: SortingState) => void
  /** The name of any column, for an order set in the table. */
  labelOfColumn: (id: string) => string
}) {
  const intl = useIntl()
  const current = sorting[0]?.id ?? 'overall'
  const heading = intl.formatMessage({ id: 'attribute.list.sort' })
  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          data-testid="attribute-list-sort"
          className={cn(chipClass(false), 'mr-1 shrink-0 max-md:min-w-11 max-md:justify-center')}
        >
          <ArrowDownUp aria-hidden="true" className="size-4" />
          <span className="sr-only">
            {heading}
            {colon}
          </span>
          <span className="max-md:sr-only">{labelOfColumn(current)}</span>
          <ChevronDown aria-hidden="true" className="size-4 max-md:hidden" />
        </button>
      }
    >
      <MenuRadioGroup
        value={current}
        onValueChange={(id) => {
          onSortingChange([{ id, desc: id !== 'player' }])
        }}
        heading={heading}
      >
        {orders.map((order) => (
          <MenuRadioItem key={order.id} value={order.id} testId={`attribute-list-sort-${order.id}`}>
            {intl.formatMessage({ id: labelOf(order.info) })}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </Menu>
  )
}

/**
 * The rows of a page as a list. The whole line is the way in (`onPress`): the
 * player beside the list from tablet width, the actions sheet on a phone.
 * Beside it, where there is a pointer to aim with, the table's own menu.
 */
export function RosterList({
  rows,
  meta,
  sortId,
  onPress,
}: {
  rows: readonly Row<Features, TableRow>[]
  meta: TableMeta
  /** The first column of the order: a score other than the overall is shown as the big number. */
  sortId: string | undefined
  onPress: (playerId: Player['id']) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const scoreId = sortId === undefined ? undefined : scoreColumnOf(sortId)
  const byOther = scoreId !== undefined && scoreId !== 'overall' ? scoreId : undefined
  return (
    <ol className="divide-y divide-border" data-testid="attribute-list">
      {rows.map((row) => {
        const { player, membership, rating, change, pending } = row.original
        const name = displayName(player)
        const open = meta.openId === player.id
        const big =
          byOther === undefined ? rating : (row.getValue<number | undefined>(byOther) ?? null)
        return (
          <li key={row.id} className={cn('flex items-center gap-1', open && 'bg-surface-muted')}>
            <button
              type="button"
              data-testid={`attribute-list-row-${player.id}`}
              aria-current={open || undefined}
              className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
              onClick={() => {
                onPress(player.id)
              }}
            >
              <Rank rank={meta.ranks.get(row.id)} podium={meta.podium} />
              <PlayerAvatar player={player} zoomable={false} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate text-sm text-text-muted">
                  <FormattedMessage id={`position.${player.position ?? 'none'}`} />
                  {membership ? (
                    <>
                      {dot}
                      <FormattedMessage id={`billing.${membership.billing}`} />
                    </>
                  ) : null}
                </span>
              </span>
              {pending ? (
                <span className="text-xs font-semibold text-warning">
                  <FormattedMessage id="attribute.list.pending" />
                </span>
              ) : null}
              {byOther === undefined || rating === null ? null : (
                /* The overall stays in sight while another score orders the list. */
                <span className="hidden w-16 text-center @xl/views:block">
                  <span className="block text-xs text-text-muted">
                    <FormattedMessage id="attribute.rating" />
                  </span>
                  <span className="font-semibold tabular-nums">{format.score(rating)}</span>
                </span>
              )}
              <span className="flex w-16 shrink-0 flex-col items-end">
                {byOther === undefined ? null : (
                  <span className="max-w-full truncate text-xs text-text-muted">
                    {intl.formatMessage({ id: labelOf(infoOf(byOther)) })}
                  </span>
                )}
                <span
                  role="img"
                  className="font-display text-3xl leading-none tabular-nums"
                  aria-label={intl.formatMessage(
                    { id: 'attribute.list.score' },
                    {
                      column: intl.formatMessage({
                        id: labelOf(byOther === undefined ? { kind: 'overall' } : infoOf(byOther)),
                      }),
                      value: format.score(big),
                    },
                  )}
                >
                  {format.score(big)}
                </span>
                {byOther === undefined && change !== undefined ? (
                  <ScoreChange change={change} />
                ) : null}
              </span>
            </button>
            <div className="shrink-0 max-md:hidden">
              <RowMenu meta={meta} player={player} membership={membership} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function infoOf(id: string): ColumnInfo {
  return orders.find((order) => order.id === id)?.info ?? { kind: 'overall' }
}

/**
 * What can be done about a player, pressed in the list on a phone: the same
 * things as the table's row menu, as big lines, and the player's whole
 * profile from the footer.
 */
export function ActionsSheet({
  open,
  onOpenChange,
  meta,
  player,
  membership,
  onOpenPlayer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  meta: TableMeta
  player: Player | undefined
  membership: Membership | undefined
  /** Shows the player in the screen's panel; without it the footer goes to the profile page. */
  onOpenPlayer: ((playerId: Player['id']) => void) | undefined
}) {
  const intl = useIntl()
  const name = player ? displayName(player) : ''
  const { actions, remove } = player
    ? rowActionsOf(meta, player, membership)
    : { actions: [], remove: undefined }
  const lineClass =
    'flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      testId="attribute-actions-sheet"
      footer={
        player === undefined ? undefined : onOpenPlayer ? (
          <button
            type="button"
            data-testid="attribute-actions-profile"
            className={buttonClass({ variant: 'primary', fullWidth: true })}
            onClick={() => {
              onOpenPlayer(player.id)
            }}
          >
            <FormattedMessage id="attribute.list.profile" />
          </button>
        ) : (
          <Link
            to="/app/jogador/$playerId"
            params={{ playerId: player.id }}
            data-testid="attribute-actions-profile"
            className={buttonClass({ variant: 'primary', fullWidth: true })}
          >
            <FormattedMessage id="attribute.list.profile" />
          </Link>
        )
      }
    >
      {player ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 pb-2">
            <PlayerAvatar player={player} size="lg" />
          </div>
          <ul className="flex flex-col">
            {actions.map((action) => (
              <li key={action.key}>
                <button
                  type="button"
                  data-testid={`sheet-${action.testId}`}
                  className={lineClass}
                  onClick={action.run}
                >
                  <action.icon aria-hidden="true" className="size-5 text-text-muted" />
                  {intl.formatMessage({ id: action.label }, { player: name })}
                </button>
              </li>
            ))}
            {remove ? (
              <li className="mt-2 border-t border-border pt-2">
                <button
                  type="button"
                  data-testid={`sheet-${remove.testId}`}
                  className={cn(lineClass, 'text-danger')}
                  onClick={remove.run}
                >
                  <remove.icon aria-hidden="true" className="size-5" />
                  {intl.formatMessage({ id: remove.label })}
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </Sheet>
  )
}
