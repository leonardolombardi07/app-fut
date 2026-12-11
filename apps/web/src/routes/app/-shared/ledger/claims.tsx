import {
  claimedCharges,
  effectiveEntries,
  mayDecideClaim,
  paidCharges,
  parseCentavos,
  seesClaim,
  type AttachmentId,
  type ChargeEntry,
  type CompetitionId,
  type GroupId,
  type LedgerAccess,
  type LedgerEntry,
  type PaymentClaim,
  type PaymentMethod,
  type PlayerId,
  type PoolId,
  type SessionId,
} from '@repo/domain'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextArea, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import {
  claimPayment,
  confirmPaymentClaim,
  refusePaymentClaim,
  usePaymentClaims,
  usePlayers,
  withdrawPaymentClaim,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../player-avatar'
import { Section } from '../screen'
import { AttachmentPicker } from './attachments'
import { useMonthName } from './describe'
import { moneyText } from './model'
import { type NameOf } from './parties'

/*
 * "Paguei": a player says they paid the pot and an organizer confirms or
 * refuses (architecture.md section 20, "Paid, said and confirmed"). A claim
 * is not money: the balance stays as it is until it is confirmed, and the
 * claim is shown beside it. Confirmed first, never optimistic. Base register.
 */

/** A refusal stays in sight this long, so the payer reads why. */
const refusalShownDays = 14
const day = 24 * 60 * 60 * 1000

/** Where a payment counts: the pelada, championship or rateio in view. */
export type ClaimPlace = {
  sessionId?: SessionId | undefined
  competitionId?: CompetitionId | undefined
  poolId?: PoolId | undefined
}

/** The claims of the group the viewer reads: their own, or everyone's for whoever manages the caixa. */
export function useVisibleClaims(
  groupId: GroupId,
  viewer: PlayerId,
  access: LedgerAccess,
): PaymentClaim[] {
  const claims = usePaymentClaims(groupId)
  return useMemo(
    () => claims.filter((claim) => seesClaim(access, viewer, claim)),
    [claims, access, viewer],
  )
}

function useFeeLabel(): (fee: ChargeEntry) => string {
  const intl = useIntl()
  const monthName = useMonthName()
  return (fee) =>
    fee.reason === 'monthly'
      ? fee.period === undefined
        ? intl.formatMessage({ id: 'ledger.charge.monthlyUndated' })
        : intl.formatMessage({ id: 'ledger.charge.monthly' }, { month: monthName(fee.period) })
      : fee.reason === 'dropIn'
        ? intl.formatMessage({ id: 'ledger.charge.dropInUndated' })
        : intl.formatMessage({ id: 'ledger.charge.other' })
}

/**
 * The pending claims and the viewer's recent refusals. Everyone in the group
 * sees the same block; who manages the caixa confirms or refuses, the payer
 * takes their own back. `quiet`: says nothing while it is empty (inside a
 * pelada's or a person's page; the caixa itself always shows it).
 */
export function ClaimsBlock({
  claims,
  viewer,
  access,
  nameOf,
  now,
  quiet = false,
}: {
  claims: readonly PaymentClaim[]
  viewer: PlayerId
  access: LedgerAccess
  nameOf: NameOf
  now: string
  quiet?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const players = usePlayers()
  const decides = mayDecideClaim(access)
  const [refusing, setRefusing] = useState<PaymentClaim>()
  const [busy, setBusy] = useState<string>()

  const shown = claims
    .filter(
      (claim) =>
        claim.state === 'pending' ||
        (claim.state === 'refused' &&
          claim.playerId === viewer &&
          Date.parse(now) - Date.parse(claim.decidedAt) < refusalShownDays * day),
    )
    .sort((a, b) => a.at.localeCompare(b.at))
  if (shown.length === 0 && quiet) return null

  function act(claim: PaymentClaim, run: () => Promise<boolean>) {
    setBusy(claim.id)
    void run().then(() => {
      setBusy(undefined)
    })
  }

  return (
    <Section
      title={intl.formatMessage({ id: decides ? 'ledger.claims.title' : 'ledger.claims.mine' })}
    >
      {shown.length === 0 ? (
        <p className="text-sm text-text-muted" data-testid="claims-empty">
          <FormattedMessage id="ledger.claims.empty" />
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border" data-testid="claims">
          {shown.map((claim) => {
            const player = players.get(claim.playerId)
            const own = claim.playerId === viewer
            return (
              <li
                key={claim.id}
                className="flex flex-col gap-2 py-3 @md:flex-row @md:items-center"
                data-testid={`claim-${claim.id}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {player === undefined ? null : <PlayerAvatar player={player} size="sm" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <FormattedMessage
                        id={own ? 'ledger.claims.saidMine' : 'ledger.claims.said'}
                        values={{
                          name: <span className="font-semibold">{nameOf(claim.playerId)}</span>,
                          amount: (
                            <span className="font-semibold tabular-nums">
                              {format.money(claim.amount)}
                            </span>
                          ),
                        }}
                      />
                    </p>
                    <p className="text-xs text-text-muted">
                      {claim.method === undefined ? null : (
                        <>
                          <FormattedMessage id={`ledger.payment.method.${claim.method}`} />
                          {dot}
                        </>
                      )}
                      {format.shortDay(claim.at)}
                      {claim.note === undefined ? null : (
                        <>
                          {dot}
                          {claim.note}
                        </>
                      )}
                    </p>
                    {claim.state === 'refused' ? (
                      <p className="text-sm text-danger" data-testid="claim-refused">
                        {claim.reason === undefined ? (
                          <FormattedMessage id="ledger.claims.refused" />
                        ) : (
                          <FormattedMessage
                            id="ledger.claims.refusedWhy"
                            values={{ reason: claim.reason }}
                          />
                        )}
                      </p>
                    ) : (
                      <p className="text-xs font-semibold text-warning">
                        <FormattedMessage id="ledger.claims.waiting" />
                      </p>
                    )}
                  </div>
                </div>
                {claim.state !== 'pending' ? null : decides ? (
                  <div className="grid grid-cols-2 gap-2 @md:flex">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="max-md:min-h-11"
                      disabled={busy !== undefined}
                      data-testid={`claim-refuse-${claim.id}`}
                      onClick={() => {
                        setRefusing(claim)
                      }}
                    >
                      <FormattedMessage id="ledger.claims.refuse" />
                    </Button>
                    <Button
                      size="sm"
                      className="max-md:min-h-11"
                      pending={busy === claim.id}
                      disabled={busy !== undefined && busy !== claim.id}
                      data-testid={`claim-confirm-${claim.id}`}
                      onClick={() => {
                        act(claim, () => confirmPaymentClaim({ claimId: claim.id }))
                      }}
                    >
                      <FormattedMessage id="ledger.claims.confirm" />
                    </Button>
                  </div>
                ) : own ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start max-md:min-h-11 @md:self-auto"
                    pending={busy === claim.id}
                    data-testid={`claim-withdraw-${claim.id}`}
                    onClick={() => {
                      act(claim, () => withdrawPaymentClaim({ claimId: claim.id }))
                    }}
                  >
                    <FormattedMessage id="ledger.claims.withdraw" />
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {refusing === undefined ? null : (
        <RefuseSheet
          claim={refusing}
          nameOf={nameOf}
          onClose={() => {
            setRefusing(undefined)
          }}
        />
      )}
    </Section>
  )
}

/** The payer reads the reason: it is the only thing they learn of the refusal. */
function RefuseSheet({
  claim,
  nameOf,
  onClose,
}: {
  claim: PaymentClaim
  nameOf: NameOf
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formId = useId()
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'ledger.claims.refuse.title' })}
      footer={
        <Button
          type="submit"
          form={formId}
          variant="danger"
          fullWidth
          pending={sending}
          data-testid="claim-refuse-submit"
        >
          <FormattedMessage id="ledger.claims.refuse.submit" />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setSending(true)
          void refusePaymentClaim({ claimId: claim.id, reason }).then((applied) => {
            setSending(false)
            if (applied) onClose()
          })
        }}
      >
        <p className="text-sm">
          <FormattedMessage
            id="ledger.claims.refuse.lead"
            values={{ name: nameOf(claim.playerId), amount: format.money(claim.amount) }}
          />
        </p>
        <TextArea
          label={intl.formatMessage({ id: 'ledger.claims.refuse.reason' })}
          value={reason}
          maxLength={500}
          className="min-h-20"
          onChange={(event) => {
            setReason(event.target.value)
          }}
          data-testid="claim-refuse-reason"
        />
      </form>
    </Sheet>
  )
}

/**
 * The viewer says they paid the pot. With fees of theirs in view, each fee is
 * its own claim, paid in full, as an organizer marks fees paid; otherwise one
 * claim of the amount typed. The balance does not move until it is confirmed.
 */
export function ClaimSheet({
  groupId,
  suggested,
  fees,
  place,
  onClose,
}: {
  groupId: GroupId
  /** What the viewer owes the pot here, offered when no fee is named. */
  suggested: number
  fees: readonly ChargeEntry[]
  place: ClaimPlace
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formId = useId()
  const feeLabel = useFeeLabel()
  const [method, setMethod] = useState<PaymentMethod>('pix')
  const [reais, setReais] = useState('')
  const [note, setNote] = useState('')
  const [attachments, setAttachments] = useState<readonly AttachmentId[]>([])
  const [uploading, setUploading] = useState(false)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const byFee = fees.length > 0
  const amount = byFee
    ? fees.reduce((total, fee) => total + fee.amount, 0)
    : reais === ''
      ? suggested
      : (parseCentavos(reais) ?? 0)
  const valid = amount > 0

  async function send(): Promise<boolean> {
    const common = {
      groupId,
      method,
      note,
      attachments,
      ...(place.sessionId === undefined ? {} : { sessionId: place.sessionId }),
      ...(place.competitionId === undefined ? {} : { competitionId: place.competitionId }),
      ...(place.poolId === undefined ? {} : { poolId: place.poolId }),
    }
    if (!byFee) return claimPayment({ ...common, amount })
    /* One claim per fee, stopping at the first refused (already reported). */
    for (const fee of fees) {
      const applied = await claimPayment({ ...common, amount: fee.amount, settles: fee.id })
      if (!applied) return false
    }
    return true
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'ledger.claim.title' })}
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          disabled={uploading}
          data-testid="claim-submit"
        >
          <FormattedMessage
            id="ledger.claim.submit"
            values={{ amount: valid ? format.money(amount) : '' }}
          />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        data-testid="claim-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          setSending(true)
          void send().then((applied) => {
            setSending(false)
            if (applied) onClose()
          })
        }}
      >
        {/* Money: read before acting, so it stays in sight rather than behind a "?". */}
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.claim.lead" />
        </p>
        {byFee ? (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border px-3">
            {fees.map((fee) => (
              <li key={fee.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-sm">{feeLabel(fee)}</span>
                <span className="text-sm font-semibold tabular-nums">
                  {format.money(fee.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <TextField
            label={intl.formatMessage({ id: 'ledger.pay.amount' })}
            required
            inputMode="decimal"
            placeholder={suggested > 0 ? moneyText(suggested) : ''}
            value={reais}
            onChange={(event) => {
              setReais(event.target.value)
            }}
            data-testid="claim-amount"
            {...(showError && !valid
              ? { error: intl.formatMessage({ id: 'ledger.pay.error' }) }
              : {})}
          />
        )}
        <Segmented
          label={intl.formatMessage({ id: 'ledger.claim.method' })}
          showLabel
          value={method}
          onValueChange={setMethod}
          options={[
            { value: 'pix', label: intl.formatMessage({ id: 'ledger.payment.method.pix' }) },
            { value: 'cash', label: intl.formatMessage({ id: 'ledger.payment.method.cash' }) },
          ]}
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

/** A player's fees in the whole caixa that still count and are not paid. */
export function unpaidFeesOf(ledger: readonly LedgerEntry[], playerId: PlayerId): ChargeEntry[] {
  const paid = paidCharges(ledger)
  return effectiveEntries(ledger).filter(
    (entry): entry is ChargeEntry =>
      entry.kind === 'charge' && entry.playerId === playerId && !paid.has(entry.id),
  )
}

/** The fees in view the viewer has not paid nor already said they paid. */
export function unclaimedFees(
  fees: readonly ChargeEntry[],
  claims: readonly PaymentClaim[],
): ChargeEntry[] {
  const claimed = claimedCharges(claims)
  return fees.filter((fee) => !claimed.has(fee.id))
}
