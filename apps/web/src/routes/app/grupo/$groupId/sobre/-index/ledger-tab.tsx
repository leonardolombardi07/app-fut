import {
  balances,
  centavos,
  ledgerAccess,
  summarize,
  type Group,
  type Standing,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLedger, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { LedgerIcon } from '../../../../-shared/destination-icons'
import { Section } from '../../../../-shared/screen'
import { LedgerSettings } from './ledger-settings'

type Figure = { id: string; label: string; value: string }

/**
 * The caixa in a few lines, as far as the viewer may see it: their own
 * position always, the pot's cash and what is owed only when the group's
 * settings show those to them, as the caixa itself does.
 */
export function LedgerFigures({ group, standing }: { group: Group; standing: Standing }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const ledger = useLedger(group.id)
  const access = ledgerAccess(standing, group.ledger)

  if (access.sees === 'none') {
    return (
      <p className="text-sm text-text-muted" data-testid="ledger-figures-none">
        <FormattedMessage id="about.ledger.none" />
      </p>
    )
  }
  const mine: number = balances(ledger).get(viewer.playerId) ?? 0
  const summary = summarize(ledger)
  const figures: Figure[] = [
    {
      id: 'cash',
      label: intl.formatMessage({ id: 'ledger.cash' }),
      value: format.money(summary.cash),
    },
    {
      id: 'outstanding',
      label: intl.formatMessage({ id: 'ledger.outstanding' }),
      value: intl.formatMessage(
        { id: 'about.ledger.outstanding' },
        { amount: format.money(summary.outstanding), count: summary.debtors },
      ),
    },
  ].filter(
    (figure) =>
      access.sees === 'everything' || (access.sees === 'spending' && figure.id === 'cash'),
  )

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
