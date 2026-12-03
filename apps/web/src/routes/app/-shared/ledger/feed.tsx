import { type LedgerEntryId, type Party, type PlayerId } from '@repo/domain'
import { MessageSquare, Paperclip } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { useMonthName } from './describe'
import { byMonth, categoryIcon, chargeIcon, itemEffect, paymentIcon, type FeedItem } from './model'
import { type NameOf } from './parties'

/** How many lines are drawn at a time. */
const pageSize = 30

function iconOf(item: FeedItem) {
  switch (item.kind) {
    case 'expense':
      return categoryIcon[item.entry.category]
    case 'payment':
    case 'payments':
      return paymentIcon
    case 'charges':
      return chargeIcon[item.reason]
  }
}

/** Who paid, under the title: "Pedro pagou R$ 180,00", "O caixa bancou", "Mensalistas · 16 pessoas". */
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
      if (absorbed) return <FormattedMessage id="ledger.row.absorbed" />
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
          {dot}
          <FormattedMessage id="ledger.row.split" values={{ count: entry.shares.length }} />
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

/** What the line means for the viewer: their part, or what comes back to them. */
function Effect({ item, viewer }: { item: FeedItem; viewer: Party }) {
  const format = useFormat()
  const effect = itemEffect(item, viewer)
  if (effect === 0) {
    return (
      <span className="text-xs text-text-muted">
        <FormattedMessage id="ledger.row.notYou" />
      </span>
    )
  }
  return effect > 0 ? (
    <span className="text-xs font-semibold text-warning">
      <FormattedMessage id="ledger.row.yourShare" values={{ amount: format.money(effect) }} />
    </span>
  ) : (
    <span className="text-xs font-semibold text-positive">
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
        className="flex min-h-16 w-full min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-surface-muted"
        data-testid={`ledger-item-${item.key}`}
      >
        <span className="flex w-9 shrink-0 flex-col items-center text-text-muted">
          <span className="text-xs uppercase">
            {intl.formatDate(day, { month: 'short', timeZone: 'UTC' })}
          </span>
          <span className="text-lg leading-none font-semibold">
            {intl.formatDate(day, { day: '2-digit', timeZone: 'UTC' })}
          </span>
        </span>
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            item.kind === 'payment' || item.kind === 'payments'
              ? 'bg-surface-muted text-positive'
              : 'bg-surface-muted text-text',
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 font-semibold">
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
          <span className="truncate text-sm text-text-muted">
            <Subtitle item={item} nameOf={nameOf} paid={paid} />
            {context === undefined ? null : (
              <>
                {dot}
                {context}
              </>
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="font-semibold tabular-nums">{format.money(total)}</span>
          <Effect item={item} viewer={viewer} />
        </span>
      </button>
      {menu}
    </li>
  )
}

/** The caixa's activity, newest first, by month. A row opens the entry. */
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
  /** The fees marked as paid. */
  paid: ReadonlySet<LedgerEntryId>
  onOpen: (item: FeedItem) => void
  /** By month, with headers. The summary shows a few lines without them. */
  grouped?: boolean
  /** A row's "more" menu, such as reversing it, where the caixa offers one. */
  menu?: (item: FeedItem, title: string) => ReactNode
}) {
  const monthName = useMonthName()
  /* A page at a time: a long-running group's history is not drawn at once. */
  const [limit, setLimit] = useState(pageSize)
  const shown = items.slice(0, limit)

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
    <div className="flex flex-col gap-4" data-testid="ledger-feed">
      {grouped ? (
        byMonth(shown).map(([month, monthItems]) => (
          <section key={month} className="flex flex-col gap-1">
            <h3 className="border-b border-border pb-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
              {monthName(month)}
            </h3>
            <ul className="flex flex-col">{monthItems.map(row)}</ul>
          </section>
        ))
      ) : (
        <ul className="flex flex-col">{shown.map(row)}</ul>
      )}
      {items.length > shown.length ? (
        <Button
          variant="ghost"
          onClick={() => {
            setLimit((current) => current + pageSize)
          }}
          data-testid="ledger-more"
        >
          <FormattedMessage id="ledger.more" values={{ count: items.length - shown.length }} />
        </Button>
      ) : null}
    </div>
  )
}
