import { type LedgerEntryId, type Party, type PlayerId } from '@repo/domain'
import { MessageSquare, Paperclip } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { useMonthName } from './describe'
import {
  byMonth,
  categoryIcon,
  chargeIcon,
  itemEffect,
  openingIcon,
  paymentIcon,
  type FeedItem,
} from './model'
import { type NameOf } from './parties'
import { useVirtualList } from '../virtual-list'

/** A line's usual height in pixels, before it is measured. */
const lineHeight = 66

type Line =
  { kind: 'month'; key: string; month: string } | { kind: 'item'; key: string; item: FeedItem }

function iconOf(item: FeedItem) {
  switch (item.kind) {
    case 'expense':
      return categoryIcon[item.entry.category]
    case 'payment':
    case 'payments':
      return paymentIcon
    case 'charges':
      return chargeIcon[item.reason]
    case 'opening':
      return openingIcon
  }
}

/** Who paid, under the title: "Pedro pagou R$ 180,00", "O caixa bancou". */
function Subtitle({
  item,
  nameOf,
  paid,
}: {
  item: FeedItem
  nameOf: NameOf
  paid: ReadonlySet<LedgerEntryId>
}) {
  const format = useFormat()
  switch (item.kind) {
    case 'expense': {
      const { entry } = item
      const absorbed =
        entry.paidBy === 'pot' && entry.shares.every((share) => share.party === 'pot')
      /* Who outside the group got the money: the line's first fact after who paid. */
      const payee =
        entry.payee === undefined ? null : (
          <>
            {dot}
            <FormattedMessage id="ledger.row.payee" values={{ name: entry.payee }} />
          </>
        )
      if (absorbed) {
        return (
          <>
            <FormattedMessage id="ledger.row.absorbed" />
            {payee}
          </>
        )
      }
      return (
        <>
          {entry.paidBy === 'pot' ? (
            <FormattedMessage id="ledger.row.potPaid" />
          ) : (
            <FormattedMessage
              id="ledger.row.paid"
              values={{ name: nameOf(entry.paidBy), amount: format.money(entry.amount) }}
            />
          )}
          {payee}
          {dot}
          {/* The pot's part is no person: a court split leaves monthly members' parts to it. */}
          <FormattedMessage
            id={
              entry.shares.some((share) => share.party === 'pot')
                ? 'ledger.row.splitWithPot'
                : 'ledger.row.split'
            }
            values={{ count: entry.shares.filter((share) => share.party !== 'pot').length }}
          />
        </>
      )
    }
    case 'payment':
      return item.entry.method === undefined ? (
        <FormattedMessage id="ledger.payment.paid" />
      ) : (
        <FormattedMessage id={`ledger.payment.method.${item.entry.method}`} />
      )
    case 'payments':
      return <FormattedMessage id="ledger.charge.people" values={{ count: item.entries.length }} />
    case 'opening':
      return <FormattedMessage id="ledger.opening.row" />
    case 'charges': {
      /* Fees are the one thing marked paid: amber while some are open, green once all are. */
      const settled = item.entries.filter((entry) => paid.has(entry.id)).length
      const done = settled === item.entries.length
      return (
        <span className={cn('font-semibold', done ? 'text-positive' : 'text-warning')}>
          {item.entries.length === 1 ? (
            <FormattedMessage id={done ? 'ledger.charge.paid' : 'ledger.charge.unpaid'} />
          ) : done ? (
            <FormattedMessage id="ledger.charge.allPaid" />
          ) : (
            <FormattedMessage
              id="ledger.charge.paidCount"
              values={{ paid: settled, count: item.entries.length }}
            />
          )}
        </span>
      )
    }
  }
}

function Effect({ item, viewer }: { item: FeedItem; viewer: Party }) {
  const format = useFormat()
  const effect = itemEffect(item, viewer)
  if (effect === 0) {
    /* Nothing of the viewer's: on a narrow row the subtitle needs that room more. */
    return (
      <span className="shrink-0 text-xs whitespace-nowrap text-text-muted @max-md/feed:hidden">
        <FormattedMessage id="ledger.row.notYou" />
      </span>
    )
  }
  return effect > 0 ? (
    <span className="shrink-0 text-xs font-semibold whitespace-nowrap text-warning">
      <FormattedMessage id="ledger.row.yourShare" values={{ amount: format.money(effect) }} />
    </span>
  ) : (
    <span className="shrink-0 text-xs font-semibold whitespace-nowrap text-positive">
      <FormattedMessage id="ledger.row.youLent" values={{ amount: format.money(-effect) }} />
    </span>
  )
}

function Row({
  item,
  title,
  viewer,
  nameOf,
  paid,
  context,
  onOpen,
  menu,
}: {
  item: FeedItem
  title: string
  viewer: Party
  nameOf: NameOf
  paid: ReadonlySet<LedgerEntryId>
  /** The pelada or championship it belongs to, when the view spans several. */
  context: string | undefined
  onOpen: () => void
  /** The row's "more" menu, beside it rather than inside the button. */
  menu: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const Icon = iconOf(item)
  const entries = 'entries' in item ? item.entries : [item.entry]
  const files = entries.reduce((sum, entry) => sum + entry.attachments.length, 0)
  const noted = entries.some((entry) => entry.note !== undefined)
  const total = 'entries' in item ? item.total : item.entry.amount
  const day = `${item.day}T12:00:00Z`

  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-16 w-full min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-2 text-left hover:bg-surface-muted @md/feed:gap-3"
        data-testid={`ledger-item-${item.key}`}
      >
        <span className="flex w-8 shrink-0 flex-col items-center text-text-muted @md/feed:w-9">
          <span className="text-xs uppercase">
            {intl.formatDate(day, { month: 'short', timeZone: 'UTC' })}
          </span>
          <span className="text-lg leading-none font-semibold">
            {intl.formatDate(day, { day: '2-digit', timeZone: 'UTC' })}
          </span>
        </span>
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl @md/feed:size-10',
            item.kind === 'payment' || item.kind === 'payments' || item.kind === 'opening'
              ? 'bg-surface-muted text-positive'
              : 'bg-surface-muted text-text',
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        {/*
         * The title shares its line with the amount only, so a narrow row
         * ellipsizes the name and never the money.
         */}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold">
              <span className="truncate">{title}</span>
              {noted ? (
                <MessageSquare
                  aria-label={intl.formatMessage({ id: 'ledger.row.note' })}
                  className="size-3.5 shrink-0 text-text-muted"
                />
              ) : null}
              {files > 0 ? (
                <Paperclip
                  aria-label={intl.formatMessage({ id: 'ledger.row.files' }, { count: files })}
                  className="size-3.5 shrink-0 text-text-muted"
                />
              ) : null}
            </span>
            <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
              {format.money(total)}
            </span>
          </span>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm text-text-muted">
              <Subtitle item={item} nameOf={nameOf} paid={paid} />
              {context === undefined ? null : (
                <>
                  {dot}
                  {context}
                </>
              )}
            </span>
            <Effect item={item} viewer={viewer} />
          </span>
        </span>
      </button>
      {/* A narrow row gives the room to the title: the entry it opens has the same edit and reverse. */}
      {menu === undefined || menu === null ? null : (
        <span className="flex shrink-0 @max-md/feed:hidden">{menu}</span>
      )}
    </li>
  )
}

export function Feed({
  items,
  viewer,
  nameOf,
  describe,
  contextOf,
  paid,
  onOpen,
  grouped = true,
  menu,
}: {
  items: readonly FeedItem[]
  viewer: PlayerId
  nameOf: NameOf
  describe: (item: FeedItem) => string
  contextOf: (item: FeedItem) => string | undefined
  paid: ReadonlySet<LedgerEntryId>
  onOpen: (item: FeedItem) => void
  /** By month, with headers. The summary shows a few lines without them. */
  grouped?: boolean
  menu?: (item: FeedItem, title: string) => ReactNode
}) {
  const monthName = useMonthName()
  /* Drawn near the screen only: a long-running group's history is years of lines. */
  const lines = useMemo(
    (): readonly Line[] =>
      grouped
        ? byMonth(items).flatMap(([month, monthItems]): Line[] => [
            { kind: 'month', key: `month:${month}`, month },
            ...monthItems.map((item): Line => ({ kind: 'item', key: item.key, item })),
          ])
        : items.map((item): Line => ({ kind: 'item', key: item.key, item })),
    [items, grouped],
  )
  const { ref, start, end } = useVirtualList({ count: lines.length, estimate: lineHeight })

  function row(item: FeedItem) {
    const title = describe(item)
    return (
      <Row
        key={item.key}
        item={item}
        title={title}
        menu={menu?.(item, title)}
        viewer={viewer}
        nameOf={nameOf}
        paid={paid}
        context={contextOf(item)}
        onOpen={() => {
          onOpen(item)
        }}
      />
    )
  }

  return (
    /* Lays out by its own width: the same list sits in a phone, a column between panes and a summary. */
    <ul ref={ref} className="@container/feed flex flex-col" data-testid="ledger-feed">
      {lines.slice(start, end).map((line, offset) =>
        line.kind === 'item' ? (
          row(line.item)
        ) : (
          <li key={line.key} className={cn('pb-1', start + offset > 0 && 'pt-4')}>
            <h3 className="border-b border-border pb-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
              {monthName(line.month)}
            </h3>
          </li>
        ),
      )}
    </ul>
  )
}
