import { centavos, ledgerAccess, type Group, type GroupId, type Standing } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Suspense } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { LedgerIcon } from '../../../../-shared/destination-icons'
import { Section } from '../../../../-shared/screen'
import { useWholeMoney } from '../../../../-shared/whole-money'
import { LedgerSettings } from './ledger-settings'

type Figure = { id: string; label: string; value: string }

/**
 * The caixa in a few lines, as far as the viewer may see it: their own
 * position always, the pot's cash and what is owed only when the group's
 * settings show those to them, as the caixa itself does. Someone who sees no
 * caixa is told so and asks nothing.
 */
export function LedgerFigures({ group, standing }: { group: Group; standing: Standing }) {
  if (ledgerAccess(standing, group.ledger).sees === 'none') {
    return (
      <p className="text-sm text-text-muted" data-testid="ledger-figures-none">
        <FormattedMessage id="about.ledger.none" />
      </p>
    )
  }
  return (
    <Suspense fallback={<div className="min-h-16" aria-hidden="true" />}>
      <Figures groupId={group.id} />
    </Suspense>
  )
}

/** The figures the server counted for this reader (`groupMoney`): what it sends is what they may see. */
function Figures({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const money = useWholeMoney(groupId).data
  if (money === undefined) {
    return (
      <p className="text-sm text-text-muted" data-testid="ledger-figures-failed">
        <FormattedMessage id="ledger.money.failed" />
      </p>
    )
  }
  const mine = money.myBalance
  const figures: Figure[] = [
    ...(money.pot === undefined
      ? []
      : [
          {
            id: 'cash',
            label: intl.formatMessage({ id: 'ledger.cash' }),
            value: format.money(money.pot.cash),
          },
        ]),
    ...(money.outstanding === undefined
      ? []
      : [
          {
            id: 'outstanding',
            label: intl.formatMessage({ id: 'ledger.outstanding' }),
            value: intl.formatMessage(
              { id: 'about.ledger.outstanding' },
              { amount: format.money(money.outstanding), count: money.debtors ?? 0 },
            ),
          },
        ]),
  ]

  return (
    <div className="flex flex-col gap-2" data-testid="ledger-figures">
      <p className="font-semibold">
        {mine > 0 ? (
          <FormattedMessage
            id="ledger.mine.owes"
            values={{ amount: format.money(centavos(mine)) }}
          />
        ) : mine < 0 ? (
          <FormattedMessage
            id="ledger.mine.getsBack"
            values={{ amount: format.money(centavos(-mine)) }}
          />
        ) : (
          <FormattedMessage id="ledger.mine.settled" />
        )}
      </p>
      {figures.map((figure) => (
        <p key={figure.id} className="flex justify-between gap-3 text-sm">
          <span className="text-text-muted">{figure.label}</span>
          <span className="font-semibold tabular-nums">{figure.value}</span>
        </p>
      ))}
    </div>
  )
}

/** The summary and the way in to the caixa, then the rules members play by in it. */
export function LedgerTab({
  group,
  standing,
  editable,
}: {
  group: Group
  standing: Standing
  editable: boolean
}) {
  const intl = useIntl()

  return (
    <div className="grid grid-cols-1 gap-6 @4xl/screen:grid-cols-2 @4xl/screen:items-start @4xl/screen:gap-x-10">
      <Section title={intl.formatMessage({ id: 'about.ledger.summary' })}>
        <Card className="flex flex-col gap-4">
          <LedgerFigures group={group} standing={standing} />
          <Link
            to="/app/grupo/$groupId/caixa"
            params={{ groupId: group.id }}
            data-testid="about-ledger-open"
            className={buttonClass({ variant: 'secondary' })}
          >
            <LedgerIcon aria-hidden="true" className="size-4" />
            <FormattedMessage id="about.ledger.open" />
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </Card>
      </Section>

      <Section title={intl.formatMessage({ id: 'about.ledger.rules' })}>
        <LedgerSettings group={group} editable={editable} />
      </Section>
    </div>
  )
}
