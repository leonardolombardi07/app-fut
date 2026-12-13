import {
  type GroupId,
  type LedgerAccess,
  type LedgerEntryId,
  type PaymentEntry,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { QueryErrorResetBoundary } from '@tanstack/react-query'
import { CatchBoundary } from '@tanstack/react-router'
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useDayLabelsSoon } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { reportCaught } from '@/lib/telemetry'
import { HistoryMore } from '../history-more'
import { useDescribe } from './describe'
import { EntryMenu } from './entry-menu'
import { EntrySheet } from './entry-sheet'
import { Feed } from './feed'
import { type Filters } from './filters'
import { feedOf, type DayOf, type EditableEntry, type Fee, type FeedItem } from './model'
import { type NameOf } from './parties'
import { useLedgerPages } from './ledger-pages'

type SessionDay = (id: SessionId) => string | undefined

type EntriesProps = {
  groupId: GroupId
  filters: Filters
  zone: string
  dayOf: DayOf
  viewer: PlayerId
  access: LedgerAccess
  nameOf: NameOf
  /** Where an entry belongs, beside its title; `sessionDay` names a pelada by its day. */
  contextOf: (item: FeedItem, sessionDay: SessionDay) => string | undefined
  /** The fees not marked paid, as the caixa's answer names them: what is not here is paid. */
  fees: readonly Fee[]
  onEdit: (entry: EditableEntry) => void
  /** The summary's few last lines, or the whole list of a view, a page at a time. */
  shown: { kind: 'recent'; lines: number } | { kind: 'all' }
  /**
   * What an empty view says: the caixa's filters by default; `none` says
   * nothing, where something above already stands in its place.
   */
  empty?: { title: string; description: string } | 'none' | undefined
}

/**
 * The entries of a view, apart from the caixa's numbers: they come a page at
 * a time from the group's history, and a page that fails says so here and
 * leaves the totals and balances standing.
 */
export function Entries(props: EntriesProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <CatchBoundary
          getResetKey={() => 'entries'}
          errorComponent={({ error, reset: again }) => (
            <EntriesFailed
              error={error}
              onRetry={() => {
                reset()
                again()
              }}
            />
          )}
        >
          <Suspense fallback={<EntriesSkeleton />}>
            <EntriesList {...props} />
          </Suspense>
        </CatchBoundary>
      )}
    </QueryErrorResetBoundary>
  )
}

function EntriesSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <div className="h-14 animate-pulse rounded-xl bg-surface-muted" />
      <div className="h-14 animate-pulse rounded-xl bg-surface-muted" />
      <div className="h-14 animate-pulse rounded-xl bg-surface-muted" />
    </div>
  )
}

function EntriesFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  useEffect(() => {
    reportCaught(error)
  }, [error])
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 py-4 text-sm sm:flex-row sm:justify-center"
      data-testid="ledger-entries-failed"
    >
      <p>
        <FormattedMessage id="ledger.entries.failed" />
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry} data-testid="ledger-entries-retry">
        <FormattedMessage id="historyPages.retry" />
      </Button>
    </div>
  )
}

function EntriesList({
  groupId,
  filters,
  zone,
  dayOf,
  viewer,
  access,
  nameOf,
  contextOf,
  fees,
  onEdit,
  shown,
  empty,
}: EntriesProps) {
  const intl = useIntl()
  const format = useFormat()
  const pages = useLedgerPages(groupId, filters, zone, dayOf)
  const { entries } = pages
  /* The days these entries name, however old: asked beside them, filled in when told. */
  const named = useMemo(() => {
    const ids = new Set<SessionId>()
    for (const entry of entries) {
      if ('sessionId' in entry && entry.sessionId !== undefined) ids.add(entry.sessionId)
    }
    for (const fee of fees) if (fee.sessionId !== undefined) ids.add(fee.sessionId)
    return [...ids]
  }, [entries, fees])
  const labels = useDayLabelsSoon(groupId, named)
  const sessionDay = useMemo(
    () => (id: SessionId) => {
      const day = labels.get(id)
      return day === undefined ? undefined : format.shortDay(day.startsAt)
    },
    [labels, format],
  )
  const describe = useDescribe(nameOf, sessionDay)
  function contextOfItem(item: FeedItem): string | undefined {
    return contextOf(item, sessionDay)
  }
  const feed = useMemo(
    () => feedOf(entries, viewer, access, dayOf),
    [entries, viewer, access, dayOf],
  )
  /*
   * Paid is what the answer does not name as unpaid: a payment outside the
   * pages (after a period's end) still counts. Which payment it was is known
   * when it is on a page, and only then can it be undone from here.
   */
  const paid = useMemo(() => {
    const unpaid = new Set<LedgerEntryId>(fees.map((fee) => fee.id))
    const settling = new Map<LedgerEntryId, PaymentEntry>()
    for (const entry of entries) {
      if (entry.kind === 'payment' && entry.settles !== undefined) {
        settling.set(entry.settles, entry)
      }
    }
    const marks = new Map<LedgerEntryId, PaymentEntry | null>()
    for (const entry of entries) {
      if (entry.kind === 'charge' && !unpaid.has(entry.id)) {
        marks.set(entry.id, settling.get(entry.id) ?? null)
      }
    }
    return marks
  }, [entries, fees])
  const paidIds = useMemo(() => new Set(paid.keys()), [paid])
  const [openKey, setOpenKey] = useState<string>()
  const open = feed.find((item) => item.key === openKey)

  const sheet = open ? (
    <EntrySheet
      item={open}
      title={describe(open)}
      onClose={() => {
        setOpenKey(undefined)
      }}
      onEdit={(entry) => {
        setOpenKey(undefined)
        onEdit(entry)
      }}
      access={access}
      viewer={viewer}
      nameOf={nameOf}
      sessionDay={sessionDay}
      paid={paid}
    />
  ) : null

  function opened(item: FeedItem) {
    setOpenKey(item.key)
  }

  let list: ReactNode
  if (shown.kind === 'recent') {
    list = (
      <Feed
        items={feed.slice(0, shown.lines)}
        viewer={viewer}
        nameOf={nameOf}
        describe={describe}
        contextOf={contextOfItem}
        paid={paidIds}
        onOpen={opened}
        grouped={false}
      />
    )
  } else if (feed.length === 0 && !pages.hasMore) {
    list =
      empty === 'none' ? null : (
        <EmptyState
          title={empty?.title ?? intl.formatMessage({ id: 'ledger.filter.empty' })}
          description={empty?.description ?? intl.formatMessage({ id: 'ledger.empty.description' })}
        />
      )
  } else {
    list = (
      <>
        <Feed
          items={feed}
          viewer={viewer}
          nameOf={nameOf}
          describe={describe}
          contextOf={contextOfItem}
          paid={paidIds}
          onOpen={opened}
          menu={(item, title) => (
            <EntryMenu item={item} title={title} access={access} viewer={viewer} onEdit={onEdit} />
          )}
        />
        <HistoryMore pages={pages} testId="ledger-entries" />
      </>
    )
  }
  return (
    <>
      {list}
      {sheet}
    </>
  )
}
