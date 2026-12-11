import {
  balances,
  ledgerAccess,
  mayDecideClaim,
  summarize,
  type GroupId,
  type PlayerId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CircleCheck, Plus, ReceiptText } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useGroup, useLedger, usePaymentClaims, useStanding } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { actionClass, actionIconClass, CardActions, openClass } from './card-actions'
import { LedgerIcon } from '../-shared/destination-icons'

/* What the viewer owes comes first: the point is that they pay. Base register. */

export function LedgerMenu({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(groupId)
  const ledger = useLedger(groupId)
  const { standing } = useStanding(groupId, viewerId)
  const claims = usePaymentClaims(groupId)
  /* Positive: the viewer owes the group; negative: the group owes them. */
  const { owed, summary } = useMemo(
    () => ({ owed: balances(ledger).get(viewerId) ?? 0, summary: summarize(ledger) }),
    [ledger, viewerId],
  )
  if (!group) return null
  const access = ledgerAccess(standing, group.ledger)
  const { sees, manage, recordOwn } = access
  /* A guest, or a member of a group that shows only one's own, sees no pot. */
  const seesPot = sees !== 'own' && sees !== 'none'
  const toConfirm = mayDecideClaim(access)
    ? claims.filter((claim) => claim.state === 'pending').length
    : 0
  return (
    <div className="flex flex-col gap-2 px-2 pb-1">
      {owed > 0 ? (
        <div
          data-testid="nav-ledger-card-debt"
          className="flex flex-col gap-2 rounded-xl border-2 border-danger p-3"
        >
          <p className="flex items-center gap-2 text-lg font-semibold text-danger">
            <LedgerIcon aria-hidden="true" className="size-6 shrink-0" />
            <FormattedMessage id="nav.card.ledger.owe" values={{ amount: format.money(owed) }} />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="nav.card.ledger.oweHint" />
          </p>
          <Link
            to="/app/grupo/$groupId/caixa"
            params={{ groupId }}
            data-testid="nav-ledger-card-pay"
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-danger px-4 font-semibold text-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
          >
            <FormattedMessage id="nav.card.ledger.pay" />
          </Link>
        </div>
      ) : (
        <p
          data-testid="nav-ledger-card-standing"
          className={cn(
            'flex items-center gap-2 rounded-xl bg-surface-muted p-3 font-semibold',
            owed < 0 && 'text-positive',
          )}
        >
          {owed < 0 ? (
            <LedgerIcon aria-hidden="true" className="size-5 shrink-0" />
          ) : (
            <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-positive" />
          )}
          {owed < 0 ? (
            <FormattedMessage
              id="nav.card.ledger.owed"
              values={{ amount: format.money(Math.abs(owed)) }}
            />
          ) : (
            <FormattedMessage id="nav.card.ledger.settled" />
          )}
        </p>
      )}
      {toConfirm === 0 ? null : (
        <Link
          to="/app/grupo/$groupId/caixa"
          params={{ groupId }}
          data-testid="nav-ledger-card-to-confirm"
          className="flex min-h-11 items-center gap-2 rounded-xl border border-action p-3 font-semibold text-action hover:underline focus-visible:outline-2 focus-visible:outline-action"
        >
          <FormattedMessage id="nav.ledger.toConfirm" values={{ count: toConfirm }} />
        </Link>
      )}
      {seesPot ? (
        <dl className="grid grid-cols-2 gap-2" data-testid="nav-ledger-card-pot">
          <div className="rounded-xl border border-border p-3">
            <dt className="text-xs text-text-muted">
              <FormattedMessage id="nav.card.ledger.cash" />
            </dt>
            <dd
              className={cn(
                'font-semibold tabular-nums',
                summary.cash < 0 ? 'text-danger' : summary.cash > 0 && 'text-positive',
              )}
            >
              {format.money(summary.cash)}
            </dd>
          </div>
          <div className="rounded-xl border border-border p-3">
            <dt className="text-xs text-text-muted">
              <FormattedMessage id="nav.card.ledger.outstanding" />
            </dt>
            <dd className="font-semibold tabular-nums">{format.money(summary.outstanding)}</dd>
          </div>
        </dl>
      ) : null}
      <CardActions
        label={intl.formatMessage({ id: 'nav.card.ledger.actions' })}
        open={
          <Link
            to="/app/grupo/$groupId/caixa"
            params={{ groupId }}
            data-testid="nav-ledger-card-open"
            className={openClass}
          >
            <FormattedMessage id="nav.card.ledger.open" />
          </Link>
        }
      >
        {sees === 'none' ? null : (
          <>
            {/* The same people the caixa lets record one: anyone else would land on nothing. */}
            {manage || recordOwn ? (
              <li>
                <Link
                  to="/app/grupo/$groupId/caixa"
                  params={{ groupId }}
                  search={{ acao: 'despesa' }}
                  data-testid="nav-ledger-card-expense"
                  className={actionClass}
                >
                  <Plus aria-hidden="true" className={actionIconClass} />
                  <span className="truncate">
                    <FormattedMessage id="nav.card.ledger.addExpense" />
                  </span>
                </Link>
              </li>
            ) : null}
            <li>
              <Link
                to="/app/grupo/$groupId/caixa"
                params={{ groupId }}
                search={{ ver: 'tudo' }}
                data-testid="nav-ledger-card-statement"
                className={actionClass}
              >
                <ReceiptText aria-hidden="true" className={actionIconClass} />
                <span className="truncate">
                  <FormattedMessage id="nav.card.ledger.statement" />
                </span>
              </Link>
            </li>
          </>
        )}
      </CardActions>
    </div>
  )
}
