import { balances, defaultLedgerSettings, ledgerAccess, type Session } from '@repo/domain'
import { Check } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useGroup, useLedger, useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { entriesIn } from './entries-in'
import { noFilters, type Filters } from './filters'

/** What the badge says: money still owed in the pelada, or all of it paid. */
type Status = { kind: 'owed'; amount: number } | { kind: 'settled' }

/** Whole reais, rounded up, for a badge too small for cents: never less than is owed. */
function useShortMoney() {
  const intl = useIntl()
  return function shortMoney(amount: number): string {
    return intl.formatNumber(Math.ceil(amount / 100), {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    })
  }
}

/** Dates do not narrow this view, so the day an entry falls on is never read. */
function anyDay(instant: string): string {
  return instant
}

/**
 * The pelada's caixa at a glance, on its Caixa tab: amber with what is still
 * missing while money is owed there, green once it is all paid, nothing
 * while nobody ever owed anything. Like the rail's Caixa item, in the base
 * register and always with words for screen readers. Who sees everyone's
 * money gets the pelada's total; anyone else, only their own part, so the
 * badge never tells more than the caixa would.
 */
export function SessionLedgerBadge({ session }: { session: Session }) {
  const viewer = useViewer().playerId
  const group = useGroup(session.groupId)
  const ledger = useLedger(session.groupId)
  const { standing } = useStanding(session.groupId, viewer)
  const short = useShortMoney()
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const everyone = access.sees === 'everything'

  const status: Status | undefined = useMemo(() => {
    if (access.sees === 'none') return undefined
    const filters: Filters = { ...noFilters, scope: { kind: 'session', id: session.id } }
    const inView = entriesIn(ledger, filters, anyDay)
    /* Somebody owed something here: a fee, or a share that is not the pot's. */
    const due = inView.filter(
      (entry) =>
        entry.kind === 'charge' ||
        (entry.kind === 'expense' && entry.shares.some((share) => share.party !== 'pot')),
    )
    const owing = balances(inView)
    if (everyone) {
      if (due.length === 0) return undefined
      let amount = 0
      for (const each of owing.values()) if (each > 0) amount += each
      return amount > 0 ? { kind: 'owed', amount } : { kind: 'settled' }
    }
    const mine = due.some((entry) =>
      entry.kind === 'charge'
        ? entry.playerId === viewer
        : entry.kind === 'expense' && entry.shares.some((share) => share.party === viewer),
    )
    if (!mine) return undefined
    const amount = owing.get(viewer) ?? 0
    return amount > 0 ? { kind: 'owed', amount } : { kind: 'settled' }
  }, [access.sees, everyone, ledger, session.id, viewer])

  if (status === undefined) return null
  const pill = 'inline-flex items-center rounded-full font-bold text-surface tabular-nums'
  return status.kind === 'owed' ? (
    <span data-testid="tab-ledger-owed" className={cn(pill, 'bg-warning px-1.5 text-xs leading-5')}>
      <span className="sr-only">
        <FormattedMessage id="ledger.tab.owed" />
      </span>
      {short(status.amount)}
    </span>
  ) : (
    <span
      data-testid="tab-ledger-settled"
      className={cn(pill, 'size-5 justify-center bg-positive')}
    >
      <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
      <span className="sr-only">
        <FormattedMessage id="ledger.pending.settled" />
      </span>
    </span>
  )
}
