import { parseCentavos, type AttachmentId, type GroupId, type OpeningEntry } from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextArea, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { recordOpening } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { AttachmentPicker } from './attachments'
import { moneyText } from './model'

/**
 * What the pot already held when the group began keeping its caixa here.
 * Never optimistic. A correction replaces the standing one, which stays in
 * the log; the server refuses a second while one stands.
 */
export function OpeningSheet({
  groupId,
  replaces,
  today,
  onClose,
}: {
  groupId: GroupId
  /** The standing opening, when correcting it. */
  replaces: OpeningEntry | undefined
  /** The caixa's day, as the date to start from. */
  today: string
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formId = useId()
  const [reais, setReais] = useState(replaces === undefined ? '' : moneyText(replaces.amount))
  const [date, setDate] = useState(replaces?.date ?? today)
  const [note, setNote] = useState(replaces?.note ?? '')
  const [attachments, setAttachments] = useState<readonly AttachmentId[]>(
    replaces?.attachments ?? [],
  )
  const [uploading, setUploading] = useState(false)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const amount = parseCentavos(reais)
  const valid = amount !== undefined && amount > 0

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({
        id: replaces === undefined ? 'ledger.opening.title' : 'ledger.opening.edit',
      })}
      /* Money: what it does is read before it is saved, not behind a "?". */
      description={intl.formatMessage({ id: 'ledger.opening.about' })}
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          disabled={uploading}
          data-testid="opening-submit"
        >
          <FormattedMessage
            id="ledger.opening.submit"
            values={{ amount: valid ? format.money(amount) : '' }}
          />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        data-testid="opening-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          setSending(true)
          void recordOpening({
            groupId,
            amount,
            date,
            note,
            attachments,
            ...(replaces === undefined ? {} : { replacesId: replaces.id }),
          }).then((applied) => {
            setSending(false)
            if (applied) onClose()
          })
        }}
      >
        {/* A phone's native date box does not fit beside the amount: they pair up once there is room. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'ledger.opening.amount' })}
              required
              inputMode="decimal"
              value={reais}
              onChange={(event) => {
                setReais(event.target.value)
              }}
              data-testid="opening-amount"
              {...(showError && !valid
                ? { error: intl.formatMessage({ id: 'ledger.opening.error' }) }
                : {})}
            />
            <TextField
              label={intl.formatMessage({ id: 'ledger.opening.date' })}
              type="date"
              required
              value={date}
              onChange={(event) => {
                if (event.target.value !== '') setDate(event.target.value)
              }}
              data-testid="opening-date"
            />
          </div>
        </div>
        <TextArea
          label={intl.formatMessage({ id: 'ledger.expense.note' })}
          placeholder={intl.formatMessage({ id: 'ledger.opening.notePlaceholder' })}
          value={note}
          maxLength={500}
          className="min-h-20"
          onChange={(event) => {
            setNote(event.target.value)
          }}
        />
        <AttachmentPicker
          groupId={groupId}
          value={attachments}
          onChange={setAttachments}
          onBusyChange={setUploading}
        />
      </form>
    </Sheet>
  )
}
