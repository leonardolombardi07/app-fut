import {
  fullName,
  balances as balancesOf,
  calendarDay,
  chargedPeriods,
  defaultLedgerSettings,
  ledgerAccess,
  mayEditPool,
  paidCharges,
  seesPool,
  pairwiseDebts,
  positions,
  postings,
  settlePlan,
  summarize,
  type ChargeEntry,
  type CompetitionId,
  type ExpenseCategory,
  type LedgerEntryId,
  type Pool,
  type PoolId,
  type SessionId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { ChevronDown, Layers, ListPlus, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ComboboxMenu } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { useSplitView } from '@/components/ui/side-panel'
import {
  chargeMonthly,
  useAttendancesOfSessions,
  useCompetitions,
  useGroup,
  useLedger,
  useMemberships,
  useNow,
  usePlayers,
  usePools,
  useSessions,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { Screen, Section } from '../../../-shared/screen'
import { Balances, type MonthlyAction, type Preset } from '../../../-shared/ledger/balances'
import { Dashboard, recentShown, type ScopeRow } from './-index/dashboard'
import { useDescribe, useMonthName } from '../../../-shared/ledger/describe'
import { EntrySheet } from '../../../-shared/ledger/entry-sheet'
import {
  ExpenseSheet,
  draftOf,
  type CompetitionChoice,
  type ExpenseDraft,
  type PoolChoice,
  type SessionChoice,
} from '../../../-shared/ledger/expense-sheet'
import { ViewControls, ViewToggle } from '../../../-shared/ledger/controls'
import { Feed } from '../../../-shared/ledger/feed'
import { EntryMenu } from '../../../-shared/ledger/entry-menu'
import { FilterBar } from './-index/filter-bar'
import {
  LedgerSearch,
  entriesIn,
  filtersOf,
  noFilters,
  searchOf,
  type Filters,
  type Scope,
} from '../../../-shared/ledger/filters'
import { Mine } from '../../../-shared/ledger/mine'
import { feedOf, moneyText, type EditableEntry, type FeedItem } from '../../../-shared/ledger/model'
import { Pane, PaneOpener, usePaneOpen } from './-index/pane'
import { Pending } from '../../../-shared/ledger/pending'
import { usePartyNames } from '../../../-shared/ledger/parties'
import { PaymentSheet, editTarget, type PaymentTarget } from '../../../-shared/ledger/payment-sheet'
import { PoolSheet } from './-index/pool-sheet'
import { ViewsPanel, type ScopeChoice } from './-index/views-panel'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/grupo/$groupId/caixa/')({
  head: () => pageHead({ title: 'meta.group.ledger.title' }),
  validateSearch: LedgerSearch,
  component: LedgerScreen,
})

/*
 * The caixa, laid out like Splitwise. It opens on a summary (its home); the
 * left pane picks a view (the summary, everything, one pelada, one
 * championship), the filters sit on top of the list, and the right pane holds
 * who owes whom for that view. Both panes close and resize. Phones get the
 * views in a sheet and the balances as a tab.
 *
 * Money is the base register: calm, exact, never optimistic and never in the
 * undo history. The app only tracks; it never holds anyone's money.
 */

/** Recent past sessions offered even before anything was spent on them. */
const recentSessions = 8

/** How many peladas and championships the summary lists by cost. */
const scopesShown = 5

/** The next month after "YYYY-MM". */
function nextPeriod(period: string): string {
  const [year = 0, month = 1] = period.split('-').map(Number)
  return month === 12
    ? `${String(year + 1)}-01`
    : `${String(year)}-${String(month + 1).padStart(2, '0')}`
}

type ExpenseForm = { draft: ExpenseDraft; replacesId: LedgerEntryId | undefined; key: number }

const presets: readonly Preset[] = [
  'courtMonth',
  'courtDay',
  'goalkeeper',
  'referee',
  'food',
  'equipment',
]

/** The shortcuts about one pelada: off while the group has none to name. */
const aboutSession: ReadonlySet<Preset> = new Set(['courtDay', 'goalkeeper', 'referee', 'food'])

function LedgerScreen() {
  const intl = useIntl()
  const format = useFormat()
  const monthName = useMonthName()
  const wide = useSplitView()
  const { groupId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters = filtersOf(search)
  const { scope } = filters
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const ledger = useLedger(groupId)
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const sessions = useSessions(groupId)
  const allCompetitions = useCompetitions()
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const nameOf = usePartyNames(players, viewer)

  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  const today = calendarDay(Date.parse(useNow()), timeZone)
  const thisMonth = today.slice(0, 7)
  const dayOf = useMemo(
    () => (instant: string) => calendarDay(Date.parse(instant), timeZone),
    [timeZone],
  )

  const [choosingView, setChoosingView] = useState(false)
  const [viewsOpen, setViewsOpen] = usePaneOpen('left')
  const [sideOpen, setSideOpen] = usePaneOpen('right')
  function setFilters(next: Filters) {
    setChoosingView(false)
    void navigate({ search: searchOf(next), replace: true })
  }
  function setScope(next: Scope) {
    /* A new view starts unfiltered: a period chosen for one pelada means nothing for another. */
    setFilters({ ...noFilters, scope: next })
  }

  /* Everything that still counts, once; each view narrows it. */
  const everything = useMemo(() => entriesIn(ledger, noFilters, dayOf), [ledger, dayOf])

  /* What was spent on each pelada and championship. */
  const spentOn = useMemo(() => {
    const totals = new Map<string, number>()
    for (const entry of everything) {
      if (entry.kind !== 'expense') continue
      for (const key of [entry.sessionId, entry.competitionId, entry.poolId]) {
        if (key !== undefined) totals.set(key, (totals.get(key) ?? 0) + entry.amount)
      }
    }
    return totals
  }, [everything])

  const charged = useMemo(() => chargedPeriods(ledger), [ledger])
  const paid = useMemo(() => paidCharges(ledger), [ledger])
  const paidIds = useMemo(() => new Set(paid.keys()), [paid])
  const seesBalances = access.sees === 'everything'

  /*
   * What is still missing in each pelada, championship and rateio: what its
   * players still owe there, as that view's balances count it. Present with 0
   * once it is all paid; absent when nobody ever owed anything there. Only
   * someone who sees everyone's money gets it, since it tells who has not paid.
   */
  const pendingOn = useMemo(() => {
    const totals = new Map<string, number>()
    if (!seesBalances) return totals
    const charges = new Map<string, ChargeEntry>()
    for (const entry of everything) if (entry.kind === 'charge') charges.set(entry.id, entry)
    const owing = new Map<string, Map<string, number>>()
    for (const entry of everything) {
      /* The same places the views put an entry in (see `entriesIn`). */
      const fee =
        entry.kind === 'payment' && entry.settles !== undefined
          ? charges.get(entry.settles)
          : undefined
      const own = fee ?? entry
      const places = [
        own.sessionId,
        own.competitionId,
        entry.kind === 'charge' ? undefined : entry.poolId,
      ]
      for (const place of places) {
        if (place === undefined) continue
        const people = owing.get(place) ?? new Map<string, number>()
        for (const posting of postings(entry)) {
          if (posting.party !== 'pot') {
            people.set(posting.party, (people.get(posting.party) ?? 0) + posting.amount)
          }
        }
        owing.set(place, people)
      }
    }
    for (const [place, people] of owing) {
      if (people.size === 0) continue
      let owed = 0
      for (const amount of people.values()) if (amount > 0) owed += amount
      totals.set(place, owed)
    }
    return totals
  }, [everything, seesBalances])

  /* Peladas worth listing: recent ones, and any that money was recorded against. */
  const listedSessions = useMemo(() => {
    const past = sessions
      .filter((session) => session.status !== 'cancelled' && session.startsAt.slice(0, 10) <= today)
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    const recent = new Set(past.slice(0, recentSessions).map((session) => session.id))
    return past.filter((session) => recent.has(session.id) || spentOn.has(session.id))
  }, [sessions, today, spentOn])
  const listedIds = useMemo(() => listedSessions.map((session) => session.id), [listedSessions])
  const attendances = useAttendancesOfSessions(listedIds)

  const sessionChoices: SessionChoice[] = useMemo(
    () =>
      listedSessions.map((session) => ({
        id: session.id,
        label: format.shortDay(session.startsAt),
        present: attendances
          .filter(
            (row) => row.sessionId === session.id && row.answer === 'in' && row.present !== false,
          )
          .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
          .map((row) => row.playerId),
      })),
    [listedSessions, attendances, format],
  )
  const competitions = useMemo(
    () => allCompetitions.filter((competition) => competition.groupId === groupId),
    [allCompetitions, groupId],
  )
  /* Rateios: organizers see them all; a member, the ones they are in. */
  const allPools = usePools(groupId)
  const pools = useMemo(
    () =>
      allPools
        .filter((pool) => seesPool(access, viewer, pool))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [allPools, access, viewer],
  )
  const poolChoices: PoolChoice[] = useMemo(
    () => pools.map((pool) => ({ id: pool.id, label: pool.name, members: pool.members })),
    [pools],
  )
  const competitionChoices: CompetitionChoice[] = useMemo(
    () => competitions.map((competition) => ({ id: competition.id, label: competition.name })),
    [competitions],
  )
  const sessionScopes: ScopeChoice<SessionId>[] = listedSessions.map((session) => ({
    id: session.id,
    label:
      session.name === undefined
        ? format.shortDay(session.startsAt)
        : `${format.shortDay(session.startsAt)}${dot}${session.name}`,
    spent: spentOn.get(session.id) ?? 0,
    pending: pendingOn.get(session.id),
  }))
  const poolScopes: ScopeChoice<PoolId>[] = pools.map((pool) => ({
    id: pool.id,
    label: pool.name,
    spent: spentOn.get(pool.id) ?? 0,
    pending: pendingOn.get(pool.id),
  }))
  const currentPool: Pool | undefined =
    scope.kind === 'pool' ? pools.find((pool) => pool.id === scope.id) : undefined
  const competitionScopes: ScopeChoice<CompetitionId>[] = competitions.map((competition) => ({
    id: competition.id,
    label: competition.name,
    spent: spentOn.get(competition.id) ?? 0,
    pending: pendingOn.get(competition.id),
  }))

  const sessionDay = useMemo(() => {
    const days = new Map<SessionId, string>(
      sessions.map((session) => [session.id, format.shortDay(session.startsAt)]),
    )
    return (id: SessionId) => days.get(id)
  }, [sessions, format])
  const competitionName = useMemo(() => {
    const names = new Map<CompetitionId, string>(
      competitions.map((competition) => [competition.id, competition.name]),
    )
    return (id: CompetitionId) => names.get(id)
  }, [competitions])
  const describe = useDescribe(nameOf, sessionDay)

  /* Members in a stable order: the viewer, then by name. */
  const people = useMemo(
    () =>
      memberships
        .map((row) => row.playerId)
        .filter((id) => players.has(id))
        .sort((a, b) => {
          if (a === viewer) return -1
          if (b === viewer) return 1
          return (fullName(players.get(a)) ?? '').localeCompare(fullName(players.get(b)) ?? '')
        }),
    [memberships, players, viewer],
  )
  const monthly = useMemo(
    () =>
      people.filter((id) =>
        memberships.some((row) => row.playerId === id && row.billing === 'monthly'),
      ),
    [people, memberships],
  )

  /* The view the left pane and the filters chose. */
  const inView = useMemo(() => entriesIn(ledger, filters, dayOf), [ledger, filters, dayOf])
  const home = scope.kind === 'home'
  const summary = useMemo(() => summarize(ledger), [ledger])
  const current = useMemo(() => positions(inView), [inView])
  const balances = useMemo(() => balancesOf(inView), [inView])
  const [simplify, setSimplify] = useState(false)
  /* Who owes whom pair by pair; simplifying only pays off where there are several. */
  const pairs = useMemo(() => pairwiseDebts(inView), [inView])
  const plan = useMemo(() => (simplify ? settlePlan(current) : pairs), [simplify, current, pairs])
  /* The viewer's own position is always the whole caixa: it is what they owe. */
  const mine = useMemo(() => positions(ledger).get(viewer), [ledger, viewer])
  const myPlan = useMemo(() => pairwiseDebts(ledger), [ledger])
  const feed = useMemo(() => feedOf(inView, viewer, access, dayOf), [inView, viewer, access, dayOf])
  const spent = inView.reduce(
    (sum, entry) => (entry.kind === 'expense' ? sum + entry.amount : sum),
    0,
  )
  const thisMonthExpenses = useMemo(
    () =>
      everything.flatMap((entry) =>
        entry.kind === 'expense' && entry.date.startsWith(thisMonth) ? [entry] : [],
      ),
    [everything, thisMonth],
  )
  const spentThisMonth = thisMonthExpenses.reduce(
    (sum, entry) => (entry.paidBy === 'pot' ? sum + entry.amount : sum),
    0,
  )
  const byCategory = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>()
    for (const entry of thisMonthExpenses) {
      totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount)
    }
    return [...totals]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [thisMonthExpenses])
  /* The fees still unpaid in a pelada's or championship's view: paying someone there marks them paid. */
  const unpaidFees = useMemo(
    () =>
      scope.kind === 'session' || scope.kind === 'competition'
        ? inView.filter(
            (entry): entry is ChargeEntry => entry.kind === 'charge' && !paid.has(entry.id),
          )
        : [],
    [scope.kind, inView, paid],
  )
  const feesOf = useMemo(() => {
    const byPlayer = new Map<string, ChargeEntry[]>()
    for (const fee of unpaidFees) {
      byPlayer.set(fee.playerId, [...(byPlayer.get(fee.playerId) ?? []), fee])
    }
    return (party: string): readonly ChargeEntry[] => byPlayer.get(party) ?? []
  }, [unpaidFees])

  const [expense, setExpense] = useState<ExpenseForm>()
  const [paying, setPaying] = useState<PaymentTarget>()
  /* The rateio being made (`new`) or changed. */
  const [poolForm, setPoolForm] = useState<Pool | 'new'>()
  const [openKey, setOpenKey] = useState<string>()
  const [tab, setTab] = useState<'main' | 'balances'>('main')
  const open = feed.find((item) => item.key === openKey)

  function startExpense(patch: Partial<ExpenseDraft>, replacesId?: LedgerEntryId) {
    /* A new expense belongs where the organizer is looking. */
    setExpense({
      key: Date.now(),
      replacesId,
      draft: {
        category: 'other',
        title: '',
        amount: '',
        date: today,
        sessionId: scope.kind === 'session' ? scope.id : undefined,
        competitionId: scope.kind === 'competition' ? scope.id : undefined,
        poolId: currentPool?.id,
        period: undefined,
        paidBy:
          currentPool !== undefined
            ? currentPool.members.includes(viewer)
              ? viewer
              : (currentPool.members[0] ?? viewer)
            : access.manage
              ? 'pot'
              : viewer,
        method: 'equal',
        selected: currentPool ? currentPool.members : access.manage ? [] : [viewer],
        amounts: {},
        units: {},
        note: '',
        attachments: [],
        ...patch,
      },
    })
  }

  /* The pelada a shortcut is about: the one in view, else the last one played. */
  const target =
    sessionChoices.find((choice) => scope.kind === 'session' && choice.id === scope.id) ??
    sessionChoices[0]
  const targetSession = sessions.find((session) => session.id === target?.id)
  const targetDay = targetSession
    ? calendarDay(Date.parse(targetSession.startsAt), timeZone)
    : today
  function preset(kind: Preset) {
    switch (kind) {
      case 'courtMonth':
        startExpense({ category: 'court', period: thisMonth, selected: ['pot'] })
        break
      case 'courtDay':
        startExpense({
          category: 'court',
          sessionId: target?.id,
          amount:
            targetSession && targetSession.courtCost > 0 ? moneyText(targetSession.courtCost) : '',
          date: targetDay,
          selected: target?.present ?? [],
        })
        break
      case 'goalkeeper':
        startExpense({
          category: 'goalkeeper',
          sessionId: target?.id,
          date: targetDay,
          selected: ['pot'],
        })
        break
      case 'referee':
        startExpense({
          category: 'referee',
          sessionId: target?.id,
          date: targetDay,
          selected: ['pot'],
        })
        break
      /* The resenha is shared by who went, as the court is. */
      case 'food':
        startExpense({
          category: 'food',
          sessionId: target?.id,
          date: targetDay,
          selected: target?.present ?? [],
        })
        break
      case 'equipment':
        startExpense({ category: 'equipment' })
        break
    }
  }

  /* The month to charge: this one, or the next once this one is done. */
  const monthlyAction: MonthlyAction | undefined = (() => {
    if (!access.manage || !group || group.monthlyFee <= 0) return undefined
    const month = charged.has(thisMonth) ? nextPeriod(thisMonth) : thisMonth
    if (charged.has(month)) return { state: 'done', monthName: monthName(month) }
    return {
      state: 'due',
      monthName: monthName(month),
      onCharge: () => chargeMonthly({ groupId, period: month }),
    }
  })()

  const canRecord = access.manage || access.recordOwn

  /* A link that asked for a new expense (the rail's Caixa card) opens it once, then leaves the address. */
  const asked = search.acao
  /* Who may record is known once the group is. */
  const ready = group !== undefined
  useEffect(() => {
    if (asked === undefined || !ready) return
    void navigate({ search: (previous) => ({ ...previous, acao: undefined }), replace: true })
    /* `despesa` is the only request there is. Only the request itself starts it, not later renders. */
    if (canRecord) startExpense({})
  }, [asked, ready])
  /* Only someone who sees everyone's money narrows the caixa down by person. */
  const filterPeople = seesBalances ? people : []

  /** Correct an entry: the sheet that recorded it, filled in, records the new version. */
  function edit(entry: EditableEntry) {
    if (entry.kind === 'expense') startExpense(draftOf(entry), entry.id)
    else setPaying(editTarget(entry))
  }

  function contextOf(item: FeedItem): string | undefined {
    if (scope.kind === 'session' || scope.kind === 'competition' || scope.kind === 'pool') {
      return undefined
    }
    if (item.kind === 'payment' || item.kind === 'payments') return undefined
    const entry = item.kind === 'expense' ? item.entry : item.entries[0]
    if (entry?.competitionId !== undefined) return competitionName(entry.competitionId)
    if (item.kind === 'expense' && item.entry.poolId !== undefined) {
      const poolId = item.entry.poolId
      return pools.find((pool) => pool.id === poolId)?.name
    }
    /* A day's drop-in fees already name their pelada in the title. */
    if (item.kind === 'expense' && entry?.sessionId !== undefined) {
      return sessionDay(entry.sessionId)
    }
    return undefined
  }

  const scopeTitle =
    scope.kind === 'session'
      ? (sessionScopes.find((each) => each.id === scope.id)?.label ??
        intl.formatMessage({ id: 'ledger.filter.sessions' }))
      : scope.kind === 'competition'
        ? (competitionName(scope.id) ?? intl.formatMessage({ id: 'ledger.filter.competitions' }))
        : scope.kind === 'pool'
          ? (currentPool?.name ?? intl.formatMessage({ id: 'ledger.pools' }))
          : intl.formatMessage({ id: home ? 'ledger.view.home' : 'ledger.filter.all' })

  /* The peladas and championships that cost the most lately, for the summary. */
  const costliest: ScopeRow[] = [
    ...sessionScopes.map((each) => ({
      scope: { kind: 'session' as const, id: each.id },
      label: each.label,
      spent: each.spent,
      pending: each.pending,
    })),
    ...competitionScopes.map((each) => ({
      scope: { kind: 'competition' as const, id: each.id },
      label: each.label,
      spent: each.spent,
      pending: each.pending,
    })),
  ]
    .filter((each) => each.spent > 0)
    .slice(0, scopesShown)

  const mineCard = access.manage ? null : (
    <Mine
      viewer={viewer}
      position={mine}
      plan={myPlan}
      access={access}
      nameOf={nameOf}
      onPaid={setPaying}
    />
  )

  /*
   * One row at every width: the two main actions share it and the shortcuts
   * shrink to their icon where the screen is narrow, so nothing is left alone
   * on a line of its own.
   */
  const actions = canRecord ? (
    <div className="flex min-w-0 flex-1 items-center gap-2 @2xl/caixa:flex-none">
      <Button
        size="sm"
        className="min-w-0 flex-1 px-3 whitespace-nowrap max-md:min-h-11 @sm/caixa:px-4 @lg/caixa:flex-none"
        data-testid="add-expense"
        onClick={() => {
          startExpense({})
        }}
      >
        <Plus aria-hidden="true" className="size-4 @max-sm/caixa:hidden" />
        <FormattedMessage id="ledger.addExpense" />
      </Button>
      {seesBalances || access.recordOwn ? (
        <Button
          variant="secondary"
          size="sm"
          className="min-w-0 flex-1 px-3 whitespace-nowrap max-md:min-h-11 @sm/caixa:px-4 @lg/caixa:flex-none"
          data-testid="settle-up"
          onClick={() => {
            const suggestion = plan.find((each) => access.manage || each.from === viewer)
            const other = people.find((id) => id !== viewer)
            setPaying(
              suggestion ??
                (access.manage
                  ? { from: other ?? 'pot', to: 'pot', amount: 0 }
                  : { from: viewer, to: other ?? 'pot', amount: 0 }),
            )
          }}
        >
          <FormattedMessage id="ledger.settleUp" />
        </Button>
      ) : null}
      {access.manage ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'ledger.shortcuts' })}
          testId="preset"
          align="end"
          value={undefined}
          options={presets.map((each) => ({
            value: each,
            label: intl.formatMessage({ id: `ledger.quick.${each}` }),
            disabled: aboutSession.has(each) && target === undefined,
          }))}
          onValueChange={preset}
          trigger={
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 px-3 max-md:min-h-11 max-md:min-w-11"
              data-testid="shortcuts"
            >
              <ListPlus aria-hidden="true" className="size-4 @md/caixa:hidden" />
              <span className="@max-md/caixa:sr-only">
                <FormattedMessage id="ledger.shortcuts" />
              </span>
              <ChevronDown aria-hidden="true" className="size-4 @max-md/caixa:hidden" />
            </Button>
          }
        />
      ) : null}
    </div>
  ) : null

  /*
   * What is still missing in the view, as the balances pane counts it. Shown
   * only where someone owed something, and only to who sees everyone's money.
   */
  const viewPending = (() => {
    if (!seesBalances) return undefined
    const due = inView.some(
      (entry) =>
        entry.kind === 'charge' ||
        (entry.kind === 'expense' && entry.shares.some((share) => share.party !== 'pot')),
    )
    if (!due) return undefined
    let owed = 0
    for (const amount of balances.values()) if (amount > 0) owed += amount
    return owed
  })()

  const hasSidePane = seesBalances || Boolean(mineCard)
  const leftOpener =
    wide && !viewsOpen ? (
      <PaneOpener
        side="left"
        label={intl.formatMessage({ id: 'ledger.views.open' })}
        onOpen={() => {
          setViewsOpen(true)
        }}
        testId="pane-views"
      />
    ) : null
  const rightOpener =
    wide && hasSidePane && !sideOpen ? (
      <PaneOpener
        side="right"
        label={intl.formatMessage({ id: 'ledger.side.open' })}
        onOpen={() => {
          setSideOpen(true)
        }}
        testId="pane-balances"
      />
    ) : null

  const scopeDetails = (
    <>
      {home ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id="ledger.scope.summary"
            values={{ count: inView.length, spent: format.money(spent) }}
          />
          {viewPending === undefined ? null : (
            <>
              {dot}
              <Pending amount={viewPending} />
            </>
          )}
        </p>
      )}
      {currentPool ? (
        <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="pool-members">
          <p className="text-sm text-text-muted">
            {intl.formatList(
              currentPool.members.map((id) => nameOf(id)),
              { type: 'conjunction' },
            )}
          </p>
          {mayEditPool(access, viewer, currentPool) ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPoolForm(currentPool)
              }}
              data-testid="pool-edit"
            >
              <FormattedMessage id="ledger.pool.edit" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  )

  /*
   * Phones: the view's name is the way to the other views, then what it
   * holds, then the actions, all scrolling with the page. Side by side once
   * the screen has the room, with the name never squeezed by the actions.
   */
  const header = (
    <div className="flex flex-col gap-3 @2xl/caixa:flex-row @2xl/caixa:items-start @2xl/caixa:justify-between">
      <div className="min-w-0 @2xl/caixa:flex-1">
        <h2 className="flex min-w-0">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setChoosingView(true)
            }}
            data-testid="open-views"
            className="-mx-2 flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left text-2xl font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
          >
            <Layers aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
            <span className="truncate" data-testid="ledger-scope-title">
              {scopeTitle}
            </span>
            <ChevronDown aria-hidden="true" className="size-5 shrink-0" />
            <span className="sr-only">
              <FormattedMessage id="ledger.views" />
            </span>
          </button>
        </h2>
        {scopeDetails}
      </div>
      {actions}
    </div>
  )

  /*
   * Desktop: a bar as tall as the panes' title rows, so the three columns share
   * one line. A closed pane's opener sits exactly where its close button was,
   * so toggling a pane never moves the control under the pointer.
   */
  const bar = (
    <div className="flex shrink-0 flex-wrap items-start gap-x-3 gap-y-1 border-b border-border px-2 py-1.5">
      {leftOpener}
      <h2
        className="flex min-h-11 min-w-0 flex-1 items-center px-2 text-lg font-semibold"
        data-testid="ledger-scope-title"
      >
        <span className="truncate">{scopeTitle}</span>
      </h2>
      {actions === null ? null : (
        <div className="flex min-h-11 min-w-0 flex-1 basis-72 items-center @2xl/caixa:flex-none @2xl/caixa:basis-auto">
          {actions}
        </div>
      )}
      {rightOpener}
    </div>
  )

  const main = home ? (
    <Dashboard
      mine={wide ? null : mineCard}
      summary={summary}
      seesPot={access.sees !== 'own'}
      spentThisMonth={spentThisMonth}
      monthName={monthName(thisMonth)}
      monthly={monthlyAction}
      byCategory={byCategory}
      scopes={costliest}
      recent={feed.slice(0, recentShown)}
      viewer={viewer}
      nameOf={nameOf}
      describe={describe}
      contextOf={contextOf}
      paid={paidIds}
      onOpen={(item) => {
        setOpenKey(item.key)
      }}
      onScope={setScope}
    />
  ) : (
    <div className="flex flex-col gap-4">
      {wide ? null : mineCard}
      <FilterBar
        key={scope.kind === 'session' || scope.kind === 'competition' ? scope.id : scope.kind}
        filters={filters}
        onChange={setFilters}
        today={today}
        people={filterPeople}
        nameOf={nameOf}
      />
      {access.manage || seesBalances ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.hiddenNote" values={{ visibility: access.sees }} />
        </p>
      )}
      {feed.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'ledger.filter.empty' })}
          description={intl.formatMessage({ id: 'ledger.empty.description' })}
        />
      ) : (
        <Feed
          items={feed}
          viewer={viewer}
          nameOf={nameOf}
          describe={describe}
          contextOf={contextOf}
          paid={paidIds}
          onOpen={(item) => {
            setOpenKey(item.key)
          }}
          menu={(item, title) => (
            <EntryMenu item={item} title={title} access={access} viewer={viewer} onEdit={edit} />
          )}
        />
      )}
    </div>
  )

  /*
   * How the balances read, at the top of the balances it acts on. Shown while it changes
   * something: based on the pairs before simplifying, so turning it on never
   * hides the control that turns it off.
   */
  const controls =
    seesBalances && pairs.length > 1 ? (
      <ViewControls label={intl.formatMessage({ id: 'ledger.controls' })}>
        <ViewToggle
          label={intl.formatMessage({ id: 'ledger.simplify' })}
          help={intl.formatMessage({ id: 'ledger.simplify.hint' })}
          checked={simplify}
          onCheckedChange={setSimplify}
          testId="ledger-simplify"
        />
      </ViewControls>
    ) : null

  const balancesPanel = seesBalances ? (
    <div className="flex min-w-0 flex-col gap-6">
      {controls}
      {home ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.scope.balancesHint" />
        </p>
      )}
      <Balances
        balances={balances}
        plan={plan}
        players={players}
        access={access}
        nameOf={nameOf}
        feesOf={feesOf}
        onPay={setPaying}
      />
    </div>
  ) : null

  const views = (
    <ViewsPanel
      scope={scope}
      onScope={setScope}
      sessions={sessionScopes}
      competitions={competitionScopes}
      pools={poolScopes}
      onNewPool={
        access.manage || access.recordOwn
          ? () => {
              setChoosingView(false)
              setPoolForm('new')
            }
          : undefined
      }
    />
  )

  const noCustody = (
    <p className="text-center text-xs text-text-muted">
      <FormattedMessage id="ledger.noCustody" />
    </p>
  )

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'ledger.title' })}
      columns
      className="lg:flex-row lg:gap-0 lg:px-0 lg:pt-0 lg:pb-0"
    >
      {wide ? (
        <>
          {viewsOpen ? (
            <Pane
              side="left"
              title={intl.formatMessage({ id: 'ledger.views' })}
              labels={{
                close: intl.formatMessage({ id: 'ledger.views.close' }),
                resize: intl.formatMessage({ id: 'ledger.views.resize' }),
              }}
              least={200}
              initial={260}
              most={420}
              onClose={() => {
                setViewsOpen(false)
              }}
              testId="pane-views"
            >
              {views}
            </Pane>
          ) : null}
          {/* The column between the panes lays out by its own width, which the panes narrow. */}
          <div className="@container/caixa flex min-w-0 flex-1 flex-col">
            {bar}
            <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 py-6 @lg/caixa:px-8">
              {home && !currentPool ? null : <div>{scopeDetails}</div>}
              {main}
              {noCustody}
            </div>
          </div>
          {hasSidePane && sideOpen ? (
            <Pane
              side="right"
              title={intl.formatMessage({ id: 'ledger.view.balances' })}
              onClose={() => {
                setSideOpen(false)
              }}
              labels={{
                close: intl.formatMessage({ id: 'ledger.side.close' }),
                resize: intl.formatMessage({ id: 'ledger.side.resize' }),
              }}
              least={280}
              initial={360}
              most={560}
              testId="pane-balances"
            >
              {mineCard}
              {balancesPanel}
            </Pane>
          ) : null}
        </>
      ) : (
        <>
          <div className="@container/caixa">{header}</div>
          {balancesPanel ? (
            <Segmented
              label={intl.formatMessage({ id: 'ledger.views' })}
              value={tab}
              onValueChange={setTab}
              options={[
                {
                  value: 'main',
                  label: intl.formatMessage({
                    id: home ? 'ledger.view.home' : 'ledger.view.activity',
                  }),
                },
                { value: 'balances', label: intl.formatMessage({ id: 'ledger.view.balances' }) },
              ]}
            />
          ) : null}
          {tab === 'balances' && balancesPanel ? (
            <Section title={intl.formatMessage({ id: 'ledger.view.balances' })}>
              {balancesPanel}
            </Section>
          ) : (
            main
          )}
          {noCustody}
          {choosingView ? (
            <Sheet
              labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
              open
              phone="full"
              onOpenChange={(next) => {
                if (!next) setChoosingView(false)
              }}
              title={intl.formatMessage({ id: 'ledger.views' })}
            >
              <div className="pb-6">{views}</div>
            </Sheet>
          ) : null}
        </>
      )}

      {expense ? (
        <ExpenseSheet
          key={expense.key}
          open
          onClose={() => {
            setExpense(undefined)
          }}
          groupId={groupId}
          initial={expense.draft}
          replacesId={expense.replacesId}
          candidates={people}
          monthly={monthly}
          sessions={sessionChoices}
          competitions={competitionChoices}
          pools={poolChoices}
          access={access}
          viewer={viewer}
          nameOf={nameOf}
        />
      ) : null}
      {paying ? (
        <PaymentSheet
          key={paying.replaces?.id ?? 'new'}
          target={paying}
          onClose={() => {
            setPaying(undefined)
          }}
          groupId={groupId}
          people={currentPool ? currentPool.members : people}
          access={access}
          viewer={viewer}
          nameOf={nameOf}
          poolId={currentPool?.id}
          sessionId={scope.kind === 'session' ? scope.id : undefined}
          competitionId={scope.kind === 'competition' ? scope.id : undefined}
        />
      ) : null}
      {poolForm === undefined ? null : (
        <PoolSheet
          pool={poolForm === 'new' ? undefined : poolForm}
          groupId={groupId}
          people={people}
          viewer={viewer}
          nameOf={nameOf}
          onClose={() => {
            setPoolForm(undefined)
          }}
          onCreated={(id) => {
            setPoolForm(undefined)
            setScope({ kind: 'pool', id })
          }}
        />
      )}
      {open ? (
        <EntrySheet
          item={open}
          title={describe(open)}
          onClose={() => {
            setOpenKey(undefined)
          }}
          onEdit={(entry) => {
            setOpenKey(undefined)
            edit(entry)
          }}
          access={access}
          viewer={viewer}
          nameOf={nameOf}
          sessionDay={sessionDay}
          paid={paid}
        />
      ) : null}
    </Screen>
  )
}
