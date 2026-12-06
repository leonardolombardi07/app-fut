import {
  type ExpenseCategory,
  type LedgerEntryId,
  type LedgerSummary,
  type PlayerId,
} from '@repo/domain'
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
import { Feed } from '../../../../-shared/ledger/feed'
import { type Scope } from '../../../../-shared/ledger/filters'
import { categoryLabel, type FeedItem } from '../../../../-shared/ledger/model'
import { type NameOf } from '../../../../-shared/ledger/parties'
import { Pending } from '../../../../-shared/ledger/pending'

/** A pelada or championship in the summary's list: what it cost and what is still missing. */
export type ScopeRow = { scope: Scope; label: string; spent: number; pending: number | undefined }

/** How many entries the summary shows; the rest are one tap away. */
export const recentShown = 6

/**
 * The caixa's home, as Splitwise's dashboard: the pot's numbers, the month's
 * fees, where the money went this month, what each pelada and championship
 * cost, and the last few entries. The full history is a view of its own.
 */
export function Dashboard({
  mine,
  summary,
  seesPot,
  spentThisMonth,
  monthName,
  monthly,
  byCategory,
  scopes,
  recent,
  viewer,
  nameOf,
  describe,
  contextOf,
  paid,
  onOpen,
  onScope,
}: {
  /** The player's own card, first thing on a phone. */
  mine: ReactNode
  summary: LedgerSummary
  seesPot: boolean
  spentThisMonth: number
  monthName: string
  monthly: MonthlyAction | undefined
  byCategory: readonly { category: ExpenseCategory; amount: number }[]
  scopes: readonly ScopeRow[]
  recent: readonly FeedItem[]
  viewer: PlayerId
  nameOf: NameOf
  describe: (item: FeedItem) => string
  contextOf: (item: FeedItem) => string | undefined
  paid: ReadonlySet<LedgerEntryId>
  onOpen: (item: FeedItem) => void
  onScope: (scope: Scope) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const largest = Math.max(1, ...byCategory.map((row) => row.amount))

  return (
    /* Laid out by its own width: on a desktop it is the column between two panes. */
    <div className="@container/dashboard flex flex-col gap-6" data-testid="ledger-dashboard">
      {mine}
      {seesPot ? (
        <SummaryTiles summary={summary} spentThisMonth={spentThisMonth} monthName={monthName} />
      ) : null}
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
        <Feed
          items={recent}
          viewer={viewer}
          nameOf={nameOf}
          describe={describe}
          contextOf={contextOf}
          paid={paid}
          onOpen={onOpen}
          grouped={false}
        />
      </Section>
    </div>
  )
}
