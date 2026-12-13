import {
  mayAmend,
  type LedgerAccess,
  type LedgerEntry,
  type LedgerEntryId,
  type PaymentEntry,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { Check, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { markPaid, reverseEntry } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { AttachmentList } from './attachments'
import { categoryLabel, editableOf, type EditableEntry, type FeedItem } from './model'
import { type NameOf } from './parties'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-semibold">{children}</dd>
    </div>
  )
}

/**
 * Paid or not, for one fee. Marking it paid records a payment that names it;
 * unmarking reverses that payment, so the log keeps both. `null` is paid by a
 * payment outside the view: it reads as paid and is undone where it shows.
 */
function PaidToggle({
  paid,
  editable,
  label,
  onMark,
  testId,
}: {
  paid: PaymentEntry | null | undefined
  editable: boolean
  label: string
  onMark: () => Promise<boolean>
  testId: string
}) {
  const [sending, setSending] = useState(false)
  const isPaid = paid !== undefined
  const text = <FormattedMessage id={isPaid ? 'ledger.charge.paid' : 'ledger.charge.unpaid'} />
  if (!editable || paid === null) {
    return <Badge tone={isPaid ? 'positive' : 'warning'}>{text}</Badge>
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={paid !== undefined}
      aria-label={label}
      disabled={sending}
      data-testid={testId}
      onClick={() => {
        setSending(true)
        const done = paid ? reverseEntry({ targetId: paid.id }) : onMark()
        void done.then(() => {
          setSending(false)
        })
      }}
      className={cn(
        'inline-flex min-h-9 min-w-24 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold disabled:opacity-50',
        paid
          ? 'border-positive text-positive'
          : 'border-border text-warning hover:bg-surface-muted',
      )}
    >
      {paid ? <Check aria-hidden="true" className="size-4" /> : null}
      {text}
    </button>
  )
}

/** Reversing is money: it asks once more before it goes. */
function ReverseButton({ entryId, onDone }: { entryId: LedgerEntryId; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  if (!confirming) {
    return (
      <Button
        variant="danger"
        onClick={() => {
          setConfirming(true)
        }}
        data-testid="entry-reverse"
      >
        <FormattedMessage id="ledger.entry.reverse" />
      </Button>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ledger.entry.reverseHint" />
      </p>
      <Button
        variant="danger"
        pending={sending}
        onClick={() => {
          setSending(true)
          void reverseEntry({ targetId: entryId }).then((applied) => {
            setSending(false)
            if (applied) onDone()
          })
        }}
        data-testid="entry-reverse-confirm"
      >
        <FormattedMessage id="ledger.entry.reverseConfirm" />
      </Button>
    </div>
  )
}

function Trail({ entry, nameOf }: { entry: LedgerEntry; nameOf: NameOf }) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <>
      {entry.note === undefined ? null : (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-text-muted">
            <FormattedMessage id="ledger.entry.note" />
          </h3>
          <p className="whitespace-pre-line" data-testid="entry-note">
            {entry.note}
          </p>
        </div>
      )}
      {entry.attachments.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-text-muted">
            <FormattedMessage id="ledger.entry.files" />
          </h3>
          <AttachmentList groupId={entry.groupId} ids={entry.attachments} />
        </div>
      )}
      <p className="text-xs text-text-muted">
        {intl.formatMessage(
          { id: 'ledger.entry.recorded' },
          { name: nameOf(entry.recordedBy), date: format.date(entry.at) },
        )}
      </p>
    </>
  )
}

/**
 * Nothing is edited in place: an expense or a payment is replaced by a new
 * version, anything else is reversed.
 */
export function EntrySheet({
  item,
  title,
  onClose,
  onEdit,
  access,
  viewer,
  nameOf,
  sessionDay,
  paid,
}: {
  item: FeedItem
  title: string
  onClose: () => void
  onEdit: (entry: EditableEntry) => void
  access: LedgerAccess
  viewer: PlayerId
  nameOf: NameOf
  sessionDay: (id: SessionId) => string | undefined
  /** Which fees are marked paid, and by which payment (`null`: one outside the view). */
  paid: ReadonlyMap<LedgerEntryId, PaymentEntry | null>
}) {
  const intl = useIntl()
  const format = useFormat()
  const total = 'entries' in item ? item.total : item.entry.amount
  const editable = editableOf(item, access, viewer)
  const footer =
    editable !== undefined ? (
      <div className="flex flex-col gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            onEdit(editable)
          }}
          data-testid="entry-edit"
        >
          <FormattedMessage id="ledger.entry.edit" />
        </Button>
        <ReverseButton entryId={editable.id} onDone={onClose} />
      </div>
    ) : (item.kind === 'payment' || item.kind === 'opening') &&
      mayAmend(access, viewer, item.entry) ? (
      <ReverseButton entryId={item.entry.id} onDone={onClose} />
    ) : undefined

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={title}
      description={format.money(total)}
      {...(footer === undefined ? {} : { footer })}
    >
      <div className="flex flex-col gap-5" data-testid="entry-sheet">
        {item.kind === 'expense' ? (
          <>
            <dl className="divide-y divide-border">
              <Fact label={intl.formatMessage({ id: 'ledger.expense.category' })}>
                <FormattedMessage id={categoryLabel[item.entry.category]} />
              </Fact>
              <Fact label={intl.formatMessage({ id: 'ledger.entry.date' })}>
                {format.date(`${item.entry.date}T12:00:00Z`)}
              </Fact>
              <Fact label={intl.formatMessage({ id: 'ledger.entry.paidBy' })}>
                {nameOf(item.entry.paidBy)}
              </Fact>
              {item.entry.payee === undefined ? null : (
                <Fact label={intl.formatMessage({ id: 'ledger.entry.payee' })}>
                  <span data-testid="entry-payee">{item.entry.payee}</span>
                </Fact>
              )}
              {item.entry.sessionId === undefined ? null : (
                <Fact label={intl.formatMessage({ id: 'ledger.entry.session' })}>
                  {sessionDay(item.entry.sessionId)}
                </Fact>
              )}
            </dl>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold text-text-muted">
                <FormattedMessage id="ledger.entry.shares" />
              </h3>
              <ul className="divide-y divide-border" data-testid="entry-shares">
                {item.entry.shares.map((share) => (
                  <li
                    key={share.party}
                    className="flex min-h-11 items-center justify-between gap-3"
                  >
                    <span className="truncate">
                      {nameOf(share.party)}
                      {share.units === undefined ? null : (
                        <span className="text-text-muted">
                          {dot}
                          <FormattedMessage
                            id="ledger.entry.units"
                            values={{ count: share.units }}
                          />
                        </span>
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">{format.money(share.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Trail entry={item.entry} nameOf={nameOf} />
          </>
        ) : null}

        {item.kind === 'payment' ? (
          <>
            <dl className="divide-y divide-border">
              <Fact label={intl.formatMessage({ id: 'ledger.pay.from' })}>
                {nameOf(item.entry.from)}
              </Fact>
              <Fact label={intl.formatMessage({ id: 'ledger.pay.to' })}>
                {nameOf(item.entry.to)}
              </Fact>
              {item.entry.method === undefined ? null : (
                <Fact label={intl.formatMessage({ id: 'ledger.entry.method' })}>
                  <FormattedMessage id={`ledger.payment.method.${item.entry.method}`} />
                </Fact>
              )}
            </dl>
            <Trail entry={item.entry} nameOf={nameOf} />
          </>
        ) : null}

        {item.kind === 'opening' ? (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ledger.opening.about" />
            </p>
            <dl className="divide-y divide-border">
              <Fact label={intl.formatMessage({ id: 'ledger.entry.date' })}>
                {format.date(`${item.entry.date}T12:00:00Z`)}
              </Fact>
            </dl>
            <Trail entry={item.entry} nameOf={nameOf} />
          </>
        ) : null}

        {item.kind === 'payments' ? (
          <ul className="divide-y divide-border" data-testid="entry-payments">
            {item.entries.map((entry) => (
              <li key={entry.id} className="flex min-h-12 items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{nameOf(entry.from)}</span>
                <span className="font-semibold tabular-nums">{format.money(entry.amount)}</span>
                {mayAmend(access, viewer, entry) ? (
                  <IconButton
                    label={intl.formatMessage(
                      { id: 'ledger.entry.reversePayment' },
                      { name: nameOf(entry.from, { you: false }) },
                    )}
                    onClick={() => {
                      void reverseEntry({ targetId: entry.id })
                    }}
                    data-testid={`payment-reverse-${entry.from}`}
                  >
                    <Undo2 aria-hidden="true" />
                  </IconButton>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {item.kind === 'charges' ? (
          <>
            <ul className="divide-y divide-border" data-testid="entry-charges">
              {item.entries.map((entry) => (
                <li key={entry.id} className="flex min-h-12 items-center gap-3">
                  <span className="min-w-0 flex-1 truncate">{nameOf(entry.playerId)}</span>
                  <span className="font-semibold tabular-nums">{format.money(entry.amount)}</span>
                  <PaidToggle
                    paid={paid.get(entry.id)}
                    editable={access.manage}
                    label={intl.formatMessage(
                      { id: 'ledger.charge.toggle' },
                      { name: nameOf(entry.playerId, { you: false }) },
                    )}
                    onMark={() =>
                      markPaid({
                        groupId: entry.groupId,
                        chargeId: entry.id,
                        playerId: entry.playerId,
                        amount: entry.amount,
                      })
                    }
                    testId={`paid-${entry.playerId}`}
                  />
                  {mayAmend(access, viewer, entry) ? (
                    <IconButton
                      label={intl.formatMessage(
                        { id: 'ledger.entry.reverseOne' },
                        { name: nameOf(entry.playerId, { you: false }) },
                      )}
                      onClick={() => {
                        void reverseEntry({ targetId: entry.id })
                      }}
                      data-testid={`charge-reverse-${entry.playerId}`}
                    >
                      <Undo2 aria-hidden="true" />
                    </IconButton>
                  ) : null}
                </li>
              ))}
            </ul>
            {item.entries.length === 1 && item.entries[0] ? (
              <Trail entry={item.entries[0]} nameOf={nameOf} />
            ) : null}
          </>
        ) : null}
      </div>
    </Sheet>
  )
}
