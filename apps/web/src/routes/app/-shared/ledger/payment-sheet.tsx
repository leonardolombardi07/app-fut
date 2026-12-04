import {
  parseCentavos,
  type AttachmentId,
  type GroupId,
  type LedgerAccess,
  type Party,
  type PaymentEntry,
  type CompetitionId,
  type PoolId,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextArea, TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { registerPayment, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { AttachmentPicker } from './attachments'
import { moneyText } from './model'
import { PartyAvatar } from './party-avatar'
import { type NameOf } from './parties'

/**
 * Who pays whom and how much, as suggested by the settle plan or a tap on a
 * balance; or a payment already recorded, to correct (`replaces`).
 */
export type PaymentTarget =
  | { from: Party; to: Party; amount: number; replaces?: undefined }
  | { from: Party; to: Party; amount: number; replaces: PaymentEntry }

/** The sheet that corrects a recorded payment, filled with what it holds. */
export function editTarget(entry: PaymentEntry): PaymentTarget {
  return { from: entry.from, to: entry.to, amount: entry.amount, replaces: entry }
}

/**
 * Record money handed over: a player paying the pot, the pot paying someone
 * back, or two players settling between themselves. Never optimistic: it shows
 * as paid only after the API has it. Correcting one records a new version that
 * takes its place, in the same pelada, championship or rateio as the old one,
 * whatever view it was opened from.
 */
export function PaymentSheet({
  target,
  onClose,
  groupId,
  people,
  access,
  viewer,
  nameOf,
  poolId,
  sessionId,
  competitionId,
}: {
  target: PaymentTarget
  onClose: () => void
  groupId: GroupId
  people: readonly PlayerId[]
  access: LedgerAccess
  viewer: PlayerId
  nameOf: NameOf
  /** Settling up inside a rateio. */
  poolId: PoolId | undefined
  /** Settling up for the pelada or championship in view, so it counts there. */
  sessionId: SessionId | undefined
  competitionId: CompetitionId | undefined
}) {
  const intl = useIntl()
  const players = usePlayers()
  const formId = useId()
  const format = useFormat()
  const editing = target.replaces
  const [from, setFrom] = useState<Party>(target.from)
  const [to, setTo] = useState<Party>(target.to)
  /* Empty means the suggested amount, so the common case needs no typing. An edit shows what it holds. */
  const [reais, setReais] = useState(editing === undefined ? '' : moneyText(editing.amount))
  const [note, setNote] = useState(editing?.note ?? '')
  const [attachments, setAttachments] = useState<readonly AttachmentId[]>(
    editing?.attachments ?? [],
  )
  const [uploading, setUploading] = useState(false)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const amount = reais === '' ? target.amount : (parseCentavos(reais) ?? 0)
  const valid = amount > 0
  const same = from === to
  /* A member records only what they handed to another player. */
  const fromChoices: readonly Party[] = access.manage ? ['pot', ...people] : [viewer]
  const toChoices: readonly Party[] = access.manage
    ? ['pot', ...people]
    : people.filter((person) => person !== viewer)
  /* Where it counts: an edit stays where the payment was, a new one goes where the caixa is looking. */
  const place =
    editing === undefined
      ? { poolId, sessionId, competitionId }
      : {
          poolId: editing.poolId,
          sessionId: editing.sessionId,
          competitionId: editing.competitionId,
        }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({
        id: editing === undefined ? 'ledger.pay.title' : 'ledger.pay.title.edit',
      })}
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          disabled={uploading}
          data-testid="payment-submit"
        >
          <FormattedMessage
            id={editing === undefined ? 'ledger.pay.submit' : 'ledger.pay.submit.edit'}
            values={{ amount: valid ? format.money(amount) : '' }}
          />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        data-testid="payment-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid || same) {
            setShowError(true)
            return
          }
          setSending(true)
          void registerPayment({
            groupId,
            from,
            to,
            amount,
            note,
            attachments,
            ...(editing?.method === undefined ? {} : { method: editing.method }),
            ...(place.poolId === undefined ? {} : { poolId: place.poolId }),
            ...(place.sessionId === undefined ? {} : { sessionId: place.sessionId }),
            ...(place.competitionId === undefined ? {} : { competitionId: place.competitionId }),
            ...(editing === undefined ? {} : { replacesId: editing.id }),
          }).then((applied) => {
            setSending(false)
            if (applied) onClose()
          })
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Combobox
            label={intl.formatMessage({ id: 'ledger.pay.from' })}
            required
            value={from}
            disabled={fromChoices.length === 1}
            options={fromChoices.map((party) => ({
              value: party,
              label: nameOf(party),
              media: <PartyAvatar party={party} players={players} />,
            }))}
            onValueChange={setFrom}
            data-testid="payment-from"
          />
          <Combobox
            label={intl.formatMessage({ id: 'ledger.pay.to' })}
            required
            value={to}
            options={toChoices.map((party) => ({
              value: party,
              label: nameOf(party),
              media: <PartyAvatar party={party} players={players} />,
            }))}
            onValueChange={setTo}
            data-testid="payment-to"
            {...(showError && same ? { error: intl.formatMessage({ id: 'ledger.pay.same' }) } : {})}
          />
        </div>
        <TextField
          label={intl.formatMessage({ id: 'ledger.pay.amount' })}
          required
          inputMode="decimal"
          placeholder={target.amount > 0 ? format.money(target.amount) : ''}
          value={reais}
          onChange={(event) => {
            setReais(event.target.value)
          }}
          data-testid="payment-amount"
          {...(showError && !valid
            ? { error: intl.formatMessage({ id: 'ledger.pay.error' }) }
            : {})}
        />
        <TextArea
          label={intl.formatMessage({ id: 'ledger.pay.note' })}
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
