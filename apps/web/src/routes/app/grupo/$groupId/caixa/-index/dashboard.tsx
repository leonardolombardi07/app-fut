import { type Centavos, type ExpenseCategory } from '@repo/domain'
import { ArrowRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Meter } from '@/components/ui/meter'
import { useFormat } from '@/lib/format'
import { Section } from '../../../../-shared/screen'
import {
  MonthlyCharge,
  SummaryTiles,
  type MonthlyAction,
} from '../../../../-shared/ledger/balances'
import { type Scope } from '../../../../-shared/ledger/filters'
import { categoryLabel } from '../../../../-shared/ledger/model'
import { Pending } from '../../../../-shared/ledger/pending'

export type ScopeRow = { scope: Scope; label: string; spent: number; pending: number | undefined }

export const recentShown = 6

export function Dashboard({
  mine,
  cash,
  opening,
  outstanding,
  spentThisMonth,
  monthName,
  monthly,
  byCategory,
  scopes,
  recent,
  onScope,
  onOpening,
}: {
  mine: ReactNode
  /** The pot's cash: absent to who does not see the group's spending. */
  cash: Centavos | undefined
  /** What the pot began with, part of the cash. */
  opening: Centavos | undefined
  /** What players still owe: absent to who does not see everyone's money. */
  outstanding: Centavos | undefined
  spentThisMonth: number
  monthName: string
  monthly: MonthlyAction | undefined
  byCategory: readonly { category: ExpenseCategory; amount: number }[]
  scopes: readonly ScopeRow[]
  /** The last few entries, a list of their own: they come apart from these totals. */
  recent: ReactNode
  onScope: (scope: Scope) => void
  /** Set while the pot is empty and no opening stands, to who may set one. */
  onOpening: (() => void) | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const largest = Math.max(1, ...byCategory.map((row) => row.amount))

  return (
    /* Laid out by its own width: on a desktop it is the column between two panes. */
    <div className="@container/dashboard flex flex-col gap-6" data-testid="ledger-dashboard">
      {mine}
      {cash === undefined ? null : (
        <SummaryTiles
          cash={cash}
          opening={opening}
          outstanding={outstanding}
          spentThisMonth={spentThisMonth}
          monthName={monthName}
        />
      )}
      {onOpening === undefined ? null : (
        <Card className="flex flex-wrap items-center gap-3" data-testid="ledger-opening-prompt">
          <p className="min-w-0 flex-1 basis-48 text-sm text-text-muted">
            <FormattedMessage id="ledger.opening.startHint" />
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="max-md:min-h-11"
            onClick={onOpening}
            data-testid="ledger-opening-start"
          >
            <FormattedMessage id="ledger.opening.start" />
          </Button>
        </Card>
      )}
      {monthly ? <MonthlyCharge monthly={monthly} /> : null}

      <div className="grid grid-cols-1 gap-6 @2xl/dashboard:grid-cols-2">
        {/* Both sections are there in every group: with nothing spent yet they say so. */}
        <Section title={intl.formatMessage({ id: 'ledger.home.byCategory' }, { month: monthName })}>
          {byCategory.length === 0 ? (
            <Card data-testid="ledger-by-category-empty">
              <p className="text-sm text-text-muted">
                <FormattedMessage id="ledger.home.byCategory.empty" values={{ month: monthName }} />
              </p>
            </Card>
          ) : (
            <Card className="flex flex-col gap-4" data-testid="ledger-by-category">
              {byCategory.map((row) => {
                const label = intl.formatMessage({ id: categoryLabel[row.category] })
                return (
                  <Meter
                    key={row.category}
                    label={label}
                    value={row.amount}
                    max={largest}
                    valueText={intl.formatMessage(
                      { id: 'ledger.home.categoryValue' },
                      { category: label, amount: format.money(row.amount) },
                    )}
                  />
                )
              })}
            </Card>
          )}
        </Section>

        <Section title={intl.formatMessage({ id: 'ledger.home.byScope' })}>
          {scopes.length === 0 ? (
            <Card data-testid="ledger-by-scope-empty">
              <p className="text-sm text-text-muted">
                <FormattedMessage id="ledger.home.byScope.empty" />
              </p>
            </Card>
          ) : (
            <Card className="flex flex-col p-1">
              <ul className="divide-y divide-border">
                {scopes.map((row) => (
                  <li
                    key={
                      row.scope.kind === 'session' || row.scope.kind === 'competition'
                        ? row.scope.id
                        : row.scope.kind
                    }
                  >
                    <button
                      type="button"
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-surface-muted"
                      onClick={() => {
                        onScope(row.scope)
                      }}
                    >
                      <span className="flex min-w-0 flex-1 flex-col py-1">
                        <span className="truncate">{row.label}</span>
                        {row.pending === undefined ? null : (
                          <span className="text-xs">
                            <Pending amount={row.pending} />
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                        {format.money(row.spent)}
                      </span>
                      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Section>
      </div>

      <Section
        title={intl.formatMessage({ id: 'ledger.home.recent' })}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onScope({ kind: 'all' })
            }}
            data-testid="ledger-see-all"
          >
            <FormattedMessage id="ledger.home.seeAll" />
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        }
      >
        {recent}
      </Section>
    </div>
  )
}
