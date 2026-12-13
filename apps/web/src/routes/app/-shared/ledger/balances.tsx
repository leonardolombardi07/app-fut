import {
  fullName,
  type Centavos,
  type LedgerAccess,
  type Player,
  type PlayerId,
  type Transfer,
} from '@repo/domain'
import { useState, type ReactElement } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { markPaid } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { notificationsShown } from '@/lib/unfinished'
import { PlayerRow } from '../player-row'
import { Section } from '../screen'
import { type Fee } from './model'
import { type NameOf } from './parties'
import { type PaymentTarget } from './payment-sheet'

export type Tone = 'neutral' | 'positive' | 'warning' | 'danger'
const toneClass: Record<Tone, string> = {
  neutral: 'text-text',
  positive: 'text-positive',
  warning: 'text-warning',
  danger: 'text-danger',
}

export function Tile({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint?: string
  tone?: Tone
}) {
  return (
    <div className="h-full rounded-2xl border border-border p-3">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">{label}</p>
      <p className={cn('mt-1 text-xl font-semibold tabular-nums', toneClass[tone])}>{value}</p>
      {hint === undefined ? null : <p className="mt-1 text-xs text-text-muted">{hint}</p>}
    </div>
  )
}

const wideColumns = {
  1: '@xl/tiles:grid-cols-1',
  2: '@xl/tiles:grid-cols-2',
  3: '@xl/tiles:grid-cols-3',
  4: '@xl/tiles:grid-cols-4',
} as const

/**
 * An odd last tile spans the row rather than sit alone in half of it. Laid out
 * by its own width, since the caixa also sits in a column beside panes and
 * side panels.
 */
export function TileGrid({ tiles, testId }: { tiles: readonly ReactElement[]; testId: string }) {
  const columns = tiles.length >= 4 ? 4 : tiles.length === 3 ? 3 : tiles.length === 2 ? 2 : 1
  return (
    <div className="@container/tiles">
      <div className={cn('grid grid-cols-2 gap-2', wideColumns[columns])} data-testid={testId}>
        {tiles.map((tile, index) => (
          <div
            key={tile.key ?? index}
            className={cn(
              'min-w-0',
              index === tiles.length - 1 && tiles.length % 2 === 1 && 'col-span-2',
              '@xl/tiles:col-span-1',
            )}
          >
            {tile}
          </div>
        ))}
      </div>
    </div>
  )
}

export function SummaryTiles({
  cash,
  opening,
  outstanding,
  spentThisMonth,
  monthName,
}: {
  cash: Centavos
  /** What the pot began with, part of the cash: the tile says so. */
  opening: Centavos | undefined
  /** Absent: the reader does not see what others owe, so the tile is not there. */
  outstanding: Centavos | undefined
  spentThisMonth: number
  monthName: string
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <TileGrid
      testId="ledger-summary"
      tiles={[
        <Tile
          key="cash"
          label={intl.formatMessage({ id: 'ledger.cash' })}
          value={format.money(cash)}
          hint={
            opening === undefined
              ? intl.formatMessage({ id: 'ledger.cash.hint' })
              : intl.formatMessage(
                  { id: 'ledger.cash.hintOpening' },
                  { amount: format.money(opening) },
                )
          }
          tone={cash > 0 ? 'positive' : cash < 0 ? 'danger' : 'neutral'}
        />,
        ...(outstanding === undefined
          ? []
          : [
              <Tile
                key="outstanding"
                label={intl.formatMessage({ id: 'ledger.outstanding' })}
                value={format.money(outstanding)}
                tone={outstanding > 0 ? 'warning' : 'positive'}
              />,
            ]),
        <Tile
          key="spent"
          label={intl.formatMessage({ id: 'ledger.spentIn' }, { month: monthName })}
          value={format.money(spentThisMonth)}
        />,
      ]}
    />
  )
}

export type Preset = 'courtMonth' | 'courtDay' | 'goalkeeper' | 'referee' | 'food' | 'equipment'

export type MonthlyAction =
  | { state: 'due'; monthName: string; onCharge: () => Promise<boolean> }
  | { state: 'done'; monthName: string }

/** Never charges a month twice. */
export function MonthlyCharge({ monthly }: { monthly: MonthlyAction }) {
  const [charging, setCharging] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        disabled={monthly.state === 'done'}
        pending={charging}
        data-testid="charge-monthly"
        onClick={() => {
          if (monthly.state !== 'due') return
          setCharging(true)
          void monthly.onCharge().then(() => {
            setCharging(false)
          })
        }}
      >
        <FormattedMessage
          id={monthly.state === 'done' ? 'ledger.monthly.done' : 'ledger.monthly.action'}
          values={{ month: monthly.monthName }}
        />
      </Button>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ledger.monthly.hint" />
      </p>
    </div>
  )
}

/** Each fee its own payment to the pot, stopping at the first one refused (already reported). */
async function markFeesPaid(fees: readonly Fee[]): Promise<boolean> {
  for (const fee of fees) {
    const applied = await markPaid({
      groupId: fee.groupId,
      chargeId: fee.id,
      playerId: fee.playerId,
      amount: fee.amount,
    })
    if (!applied) return false
  }
  return true
}

/**
 * Where the person has unpaid fees in view, it marks those fees paid, like
 * the toggle on the fee itself. Else it opens the payment sheet.
 */
function PayButton({
  fees,
  onSheet,
  variant,
  testId,
}: {
  fees: readonly Fee[]
  onSheet: () => void
  variant: 'secondary' | 'ghost'
  testId?: string
}) {
  const [sending, setSending] = useState(false)
  return (
    <Button
      variant={variant}
      size="sm"
      pending={sending}
      {...(testId === undefined ? {} : { 'data-testid': testId })}
      onClick={() => {
        if (fees.length === 0) {
          onSheet()
          return
        }
        setSending(true)
        void markFeesPaid(fees).then(() => {
          setSending(false)
        })
      }}
    >
      <FormattedMessage id="ledger.register" />
    </Button>
  )
}

/** Organizers register a payment from here; members who may see it only read. */
export function Balances({
  balances,
  plan,
  players,
  access,
  nameOf,
  feesOf,
  onPay,
}: {
  balances: ReadonlyMap<PlayerId, Centavos>
  plan: readonly Transfer[]
  players: ReadonlyMap<PlayerId, Player>
  access: LedgerAccess
  nameOf: NameOf
  /** A player's unpaid fees in this view: paying marks them paid. */
  feesOf: (party: Transfer['from']) => readonly Fee[]
  onPay: (target: PaymentTarget) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  /* Mock of the reminder intent: the app, not the organizer, nudges who owes. Nothing sends yet outside the prototype. */
  const [reminded, setReminded] = useState(false)

  const sorted = [...balances]
    .flatMap(([playerId, amount]) => {
      const player = players.get(playerId)
      return player ? [{ player, amount }] : []
    })
    .sort((a, b) => b.amount - a.amount || fullName(a.player).localeCompare(fullName(b.player)))
  const owing = sorted.filter((row) => row.amount > 0)
  const owed = sorted.filter((row) => row.amount < 0).reverse()

  if (sorted.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'ledger.allSettled.title' })}
        description={intl.formatMessage({ id: 'ledger.allSettled.description' })}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {owing.length === 0 ? null : (
        <Section
          title={intl.formatMessage({ id: 'ledger.section.owingCount' }, { count: owing.length })}
          {...(access.manage && notificationsShown
            ? {
                action: (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={reminded}
                    data-testid="remind-all"
                    onClick={() => {
                      setReminded(true)
                    }}
                  >
                    <FormattedMessage id={reminded ? 'ledger.reminded' : 'ledger.remind'} />
                  </Button>
                ),
              }
            : {})}
        >
          <ul className="divide-y divide-border" data-testid="ledger-owing">
            {owing.map(({ player, amount }) => (
              <PlayerRow
                key={player.id}
                player={player}
                detail={
                  <span className="font-semibold text-warning">
                    <FormattedMessage id="ledger.owes" values={{ amount: format.money(amount) }} />
                  </span>
                }
                trailing={
                  access.manage ? (
                    <PayButton
                      variant="secondary"
                      fees={feesOf(player.id)}
                      testId={`pay-${player.id}`}
                      onSheet={() => {
                        /* Settle what the plan says this person pays, first to whom they owe most. */
                        const transfer = plan.find((each) => each.from === player.id)
                        onPay(transfer ?? { from: player.id, to: 'pot', amount })
                      }}
                    />
                  ) : undefined
                }
              />
            ))}
          </ul>
        </Section>
      )}
      {owed.length === 0 ? null : (
        <Section title={intl.formatMessage({ id: 'ledger.section.owed' })}>
          <ul className="divide-y divide-border" data-testid="ledger-owed">
            {owed.map(({ player, amount }) => (
              <PlayerRow
                key={player.id}
                player={player}
                detail={
                  <span className="font-semibold text-positive">
                    <FormattedMessage
                      id="ledger.getsBack"
                      values={{ amount: format.money(Math.abs(amount)) }}
                    />
                  </span>
                }
              />
            ))}
          </ul>
        </Section>
      )}
      {plan.length === 0 ? null : (
        <Section title={intl.formatMessage({ id: 'ledger.section.plan' })}>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="ledger.section.planHint" />
          </p>
          <ul className="divide-y divide-border" data-testid="ledger-plan">
            {plan.map((transfer) => (
              <li
                key={`${transfer.from}-${transfer.to}`}
                className="flex min-h-12 items-center gap-3 py-1"
              >
                <span className="min-w-0 flex-1 text-sm">
                  <FormattedMessage
                    id="ledger.transfer"
                    values={{
                      from: <span className="font-semibold">{nameOf(transfer.from)}</span>,
                      to: <span className="font-semibold">{nameOf(transfer.to)}</span>,
                      amount: (
                        <span className="font-semibold text-warning tabular-nums">
                          {format.money(transfer.amount)}
                        </span>
                      ),
                    }}
                  />
                </span>
                {access.manage ? (
                  <PayButton
                    variant="ghost"
                    fees={transfer.to === 'pot' ? feesOf(transfer.from) : []}
                    onSheet={() => {
                      onPay(transfer)
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
