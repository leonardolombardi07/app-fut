import {
  centavos,
  displayName,
  effectiveEntries,
  summarize,
  type Centavos,
  type GroupId,
  type LedgerEntry,
  type Player,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import {
  chargeMonthly,
  now,
  registerPayment,
  reverseEntry,
  useGroup,
  useGroupInsights,
  useLedger,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { PlayerRow } from '../../../-shared/player-row'
import { Screen, Section } from '../../../-shared/screen'
import { dot } from '@/lib/punctuation'

export const Route = createFileRoute('/app/grupo/$groupId/caixa/')({
  component: LedgerScreen,
})

/*
 * Money is the base register: calm, exact, no celebration styling. The app only
 * tracks; it never holds anyone's money. Nothing here is optimistic.
 */

function entryLabel(entry: LedgerEntry): MessageKey {
  if (entry.kind === 'charge') return `ledger.entry.charge.${entry.reason}`
  if (entry.kind === 'payment') return `ledger.entry.payment.${entry.method}`
  return 'ledger.entry.reversed'
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border p-3">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  )
}

/** Mock of the provider's Pix charge: a code to copy and a way to simulate the webhook. */
function PixSheet({
  target,
  onClose,
  groupId,
}: {
  target: { player: Player; amount: Centavos } | undefined
  onClose: () => void
  groupId: GroupId
}) {
  const intl = useIntl()
  const format = useFormat()
  const [paid, setPaid] = useState(false)
  return (
    <Sheet
      open={target !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          setPaid(false)
          onClose()
        }
      }}
      title={intl.formatMessage({ id: 'ledger.pix.title' })}
      description={intl.formatMessage({ id: 'ledger.pix.description' })}
    >
      {target === undefined ? null : (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <span className="text-text-muted">
              <FormattedMessage id="ledger.pix.amount" />
            </span>
            <span className="text-2xl font-semibold">{format.money(target.amount)}</span>
          </div>
          <TextField
            label={intl.formatMessage({ id: 'ledger.pix.code' })}
            readOnly
            value={`00020126580014br.gov.bcb.pix0136mock-${target.player.id}5204000053039865802BR`}
          />
          <p role="status" className="text-center font-semibold">
            {paid ? (
              <FormattedMessage id="ledger.pix.paid" />
            ) : (
              <FormattedMessage id="ledger.pix.waiting" />
            )}
          </p>
          {paid ? (
            <Button fullWidth onClick={onClose}>
              <FormattedMessage id="common.close" />
            </Button>
          ) : (
            <Button
              variant="secondary"
              fullWidth
              data-testid="pix-simulate"
              onClick={() => {
                /* Money is never optimistic: "paid" shows only after the API confirms. */
                void registerPayment({
                  groupId,
                  playerId: target.player.id,
                  amount: target.amount,
                  method: 'pix',
                }).then((applied) => {
                  if (applied) setPaid(true)
                })
              }}
            >
              <FormattedMessage id="ledger.pix.simulate" />
            </Button>
          )}
        </div>
      )}
    </Sheet>
  )
}

function PaymentSheet({
  target,
  onClose,
  groupId,
}: {
  target: { player: Player; amount: Centavos } | undefined
  onClose: () => void
  groupId: GroupId
}) {
  const intl = useIntl()
  const format = useFormat()
  const [reais, setReais] = useState('')
  const [method, setMethod] = useState<'pix' | 'cash'>('pix')
  const [showError, setShowError] = useState(false)

  /* Empty means "the full amount owed", so the common case needs no typing. */
  const amount =
    reais === '' ? (target?.amount ?? 0) : Math.round(Number(reais.replace(',', '.')) * 100)
  const valid = Number.isFinite(amount) && amount > 0

  function reset() {
    setReais('')
    setMethod('pix')
    setShowError(false)
  }

  return (
    <Sheet
      open={target !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          reset()
          onClose()
        }
      }}
      title={intl.formatMessage({ id: 'ledger.pay.title' })}
      {...(target ? { description: displayName(target.player) } : {})}
    >
      {target === undefined ? null : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid) {
              setShowError(true)
              return
            }
            void registerPayment({ groupId, playerId: target.player.id, amount, method }).then(
              (applied) => {
                if (!applied) return
                reset()
                onClose()
              },
            )
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'ledger.pay.amount' })}
            inputMode="decimal"
            placeholder={format.money(target.amount)}
            value={reais}
            onChange={(event) => {
              setReais(event.target.value)
            }}
            data-testid="payment-amount"
            {...(showError && !valid
              ? { error: intl.formatMessage({ id: 'ledger.pay.error' }) }
              : {})}
          />
          <Segmented
            label={intl.formatMessage({ id: 'ledger.pay.method' })}
            value={method}
            onValueChange={setMethod}
            options={[
              { value: 'pix', label: intl.formatMessage({ id: 'ledger.pay.method.pix' }) },
              { value: 'cash', label: intl.formatMessage({ id: 'ledger.pay.method.cash' }) },
            ]}
          />
          <Button type="submit" fullWidth data-testid="payment-submit">
            <FormattedMessage
              id="ledger.pay.submit"
              values={{ amount: valid ? format.money(amount) : '' }}
            />
          </Button>
        </form>
      )}
    </Sheet>
  )
}

type Connection = 'none' | 'pending' | 'done'
const connectionLabel: Record<Exclude<Connection, 'none'>, MessageKey> = {
  pending: 'ledger.connect.pending',
  done: 'ledger.connect.done',
}

function LedgerScreen() {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const ledger = useLedger(groupId)
  const players = usePlayers()
  const insights = useGroupInsights(groupId)
  const { can } = useStanding(groupId, viewer.playerId)

  const [paying, setPaying] = useState<{ player: Player; amount: Centavos }>()
  const [pix, setPix] = useState<{ player: Player; amount: Centavos }>()
  /* Mock of the reminder intent: the app, not the organizer, nudges who owes. */
  const [reminded, setReminded] = useState(false)
  /* Mock of provider onboarding: each payee connects an account of their own. */
  const [connection, setConnection] = useState<Connection>('none')
  const [monthlyDone, setMonthlyDone] = useState(false)
  /* The billing month, in the app's timezone: "2026-11" and "novembro". */
  const period = intl
    .formatDate(now(), { year: 'numeric', month: '2-digit' })
    .split('/')
    .reverse()
    .join('-')
  const monthName = intl.formatDate(now(), { month: 'long' })

  const summary = useMemo(() => summarize(ledger), [ledger])
  const owing = useMemo(
    () =>
      [...insights.balances]
        .filter(([, balance]) => balance > 0)
        .sort(([, a], [, b]) => b - a)
        .flatMap(([playerId, balance]) => {
          const player = players.get(playerId)
          return player ? [{ player, balance }] : []
        }),
    [insights.balances, players],
  )
  const reversedIds = useMemo(
    () => new Set(ledger.flatMap((entry) => (entry.kind === 'reversal' ? [entry.reversesId] : []))),
    [ledger],
  )
  const history = useMemo(() => effectiveEntries(ledger).reverse().slice(0, 12), [ledger])

  const viewerPlayer = players.get(viewer.playerId)
  const myBalance = insights.balances.get(viewer.playerId) ?? centavos(0)
  const manage = can('ledger.edit')

  return (
    <Screen kicker={group?.name ?? ''} title={intl.formatMessage({ id: 'ledger.title' })}>
      {manage ? (
        <>
          <div className="grid grid-cols-2 gap-2" data-testid="ledger-summary">
            <Tile
              label={intl.formatMessage({ id: 'ledger.outstanding' })}
              value={format.money(summary.outstanding)}
            />
            <Tile
              label={intl.formatMessage({ id: 'ledger.received' })}
              value={format.money(summary.received)}
            />
          </div>

          {group && group.monthlyFee > 0 ? (
            <div className="flex flex-col gap-1">
              <Button
                variant="secondary"
                disabled={monthlyDone}
                data-testid="charge-monthly"
                onClick={() => {
                  void chargeMonthly({ groupId, period }).then((applied) => {
                    if (applied) setMonthlyDone(true)
                  })
                }}
              >
                <FormattedMessage
                  id={monthlyDone ? 'ledger.monthly.done' : 'ledger.monthly.action'}
                  values={{ month: monthName }}
                />
              </Button>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="ledger.monthly.hint" />
              </p>
            </div>
          ) : null}

          <Card className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">
                <FormattedMessage id="ledger.connect.title" />
              </p>
              {connection === 'none' ? null : (
                <Badge tone={connection === 'done' ? 'positive' : 'warning'}>
                  <FormattedMessage id={connectionLabel[connection]} />
                </Badge>
              )}
            </div>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ledger.connect.description" />
            </p>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ledger.connect.monthly" />
            </p>
            {connection === 'done' ? null : (
              <Button
                variant="secondary"
                size="sm"
                data-testid="connect-account"
                onClick={() => {
                  setConnection(connection === 'none' ? 'pending' : 'done')
                }}
              >
                {connection === 'none' ? (
                  <FormattedMessage id="ledger.connect.action" />
                ) : (
                  <FormattedMessage id="ledger.connect.done" />
                )}
              </Button>
            )}
          </Card>

          {owing.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'ledger.allSettled.title' })}
              description={intl.formatMessage({ id: 'ledger.allSettled.description' })}
            />
          ) : (
            <Section
              title={intl.formatMessage(
                { id: 'ledger.section.owingCount' },
                { count: owing.length },
              )}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={reminded}
                  data-testid="remind-all"
                  onClick={() => {
                    setReminded(true)
                  }}
                >
                  {reminded ? (
                    <FormattedMessage id="ledger.reminded" />
                  ) : (
                    <FormattedMessage id="ledger.remind" />
                  )}
                </Button>
              }
            >
              <ul className="divide-y divide-border" data-testid="ledger-owing">
                {owing.map(({ player, balance }) => (
                  <PlayerRow
                    key={player.id}
                    player={player}
                    detail={
                      <FormattedMessage
                        id="ledger.owes"
                        values={{ amount: format.money(balance) }}
                      />
                    }
                    trailing={
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid={`pay-${player.id}`}
                        onClick={() => {
                          setPaying({ player, amount: balance })
                        }}
                      >
                        <FormattedMessage id="ledger.register" />
                      </Button>
                    }
                  />
                ))}
              </ul>
            </Section>
          )}

          <Section title={intl.formatMessage({ id: 'ledger.section.history' })}>
            <ul className="divide-y divide-border">
              {history.map((entry) => {
                const player = players.get(entry.playerId)
                if (!player) return null
                return (
                  <li key={entry.id} className="flex min-h-14 items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{displayName(player)}</p>
                      <p className="truncate text-sm text-text-muted">
                        <FormattedMessage id={entryLabel(entry)} />
                        {dot}
                        {format.date(entry.at)}
                      </p>
                    </div>
                    <span
                      className={
                        entry.kind === 'payment' ? 'font-semibold text-positive' : 'font-semibold'
                      }
                    >
                      {format.money(entry.amount)}
                    </span>
                    <IconButton
                      label={intl.formatMessage(
                        { id: 'ledger.entry.reverse' },
                        { name: displayName(player) },
                      )}
                      disabled={reversedIds.has(entry.id)}
                      onClick={() => {
                        void reverseEntry({ targetId: entry.id })
                      }}
                    >
                      <Undo2 aria-hidden="true" />
                    </IconButton>
                  </li>
                )
              })}
            </ul>
          </Section>
        </>
      ) : (
        <Card className="flex flex-col gap-3" data-testid="my-ledger">
          <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="ledger.mine.title" />
          </p>
          <p className="text-2xl font-semibold">
            {myBalance > 0 ? (
              <FormattedMessage
                id="ledger.mine.owes"
                values={{ amount: format.money(myBalance) }}
              />
            ) : (
              <FormattedMessage id="ledger.mine.settled" />
            )}
          </p>
          {myBalance > 0 && viewerPlayer ? (
            <Button
              fullWidth
              data-testid="pay-pix"
              onClick={() => {
                setPix({ player: viewerPlayer, amount: myBalance })
              }}
            >
              <FormattedMessage id="ledger.mine.pay" />
            </Button>
          ) : null}
        </Card>
      )}

      <p className="text-center text-xs text-text-muted">
        <FormattedMessage id="ledger.noCustody" />
      </p>

      <PaymentSheet
        target={paying}
        onClose={() => {
          setPaying(undefined)
        }}
        groupId={groupId}
      />
      <PixSheet
        target={pix}
        onClose={() => {
          setPix(undefined)
        }}
        groupId={groupId}
      />
    </Screen>
  )
}
