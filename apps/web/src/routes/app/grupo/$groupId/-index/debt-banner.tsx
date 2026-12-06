import { type Centavos, type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { useFormat } from '@/lib/format'
import { LedgerIcon } from '../../../-shared/destination-icons'

/**
 * What the person owes, first thing on the group's home and impossible to
 * miss: the goal is that they pay. Assertive through weight and colour, not
 * tone: base register, no volt, no playful type, plain words.
 */
export function DebtBanner({ groupId, owed }: { groupId: GroupId; owed: Centavos }) {
  const format = useFormat()
  return (
    <section
      data-testid="home-debt"
      className="flex flex-col gap-3 rounded-2xl border-2 border-danger bg-surface p-4 sm:flex-row sm:items-center"
    >
      <LedgerIcon aria-hidden="true" className="size-8 shrink-0 text-danger" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="text-lg font-semibold text-danger">
          <FormattedMessage id="home.debt.title" values={{ amount: format.money(owed) }} />
        </h2>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="home.debt.description" />
        </p>
      </div>
      <Link
        to="/app/grupo/$groupId/caixa"
        params={{ groupId }}
        data-testid="home-debt-pay"
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-danger px-5 font-semibold text-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
      >
        <FormattedMessage id="home.debt.action" />
      </Link>
    </section>
  )
}
