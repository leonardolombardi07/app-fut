import {
  billingOf,
  fullName,
  calendarDay,
  defaultLedgerSettings,
  ledgerAccess,
  mayEditPool,
  seesPool,
  settlePlan,
  type Centavos,
  type CompetitionId,
  type GroupId,
  type PlayerId,
  type LedgerEntryId,
  type OpeningEntry,
  type Pool,
  type PoolId,
  SessionId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { ChevronDown, Layers, ListPlus, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { useSplitView } from '@/components/ui/side-panel'
import {
  chargeMonthly,
  coreSubject,
  useAttendancesOfSessions,
  useGroup,
  useGroupCompetitions,
  useGroupMoney,
  useMemberships,
  useNow,
  usePlayers,
  usePools,
  useDayLabels,
  useHeldSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { Screen, Section } from '../../../-shared/screen'
import { Balances, type MonthlyAction, type Preset } from '../../../-shared/ledger/balances'
import { Dashboard, recentShown, type ScopeRow } from './-index/dashboard'
import { useMonthName } from '../../../-shared/ledger/describe'
import {
  ExpenseSheet,
  draftOf,
  type CompetitionChoice,
  type ExpenseDraft,
  type PoolChoice,
  type SessionChoice,
} from '../../../-shared/ledger/expense-sheet'
import { ViewControls, ViewToggle } from '../../../-shared/ledger/controls'
import { FilterBar } from './-index/filter-bar'
import { Entries } from '../../../-shared/ledger/entries'
import { servedMoney, viewOfFilters, type ServedMoney } from '../../../-shared/ledger/served'
import {
  LedgerSearch,
  filtersOf,
  noFilters,
  searchOf,
  type Filters,
  type Scope,
} from '../../../-shared/ledger/filters'
import { Mine } from '../../../-shared/ledger/mine'
import { ClaimsBlock, type ClaimPlace } from '../../../-shared/ledger/claims'
import {
  moneyText,
  type EditableEntry,
  type Fee,
  type FeedItem,
} from '../../../-shared/ledger/model'
import { Pane, PaneOpener, usePaneOpen } from './-index/pane'
import { Pending } from '../../../-shared/ledger/pending'
import { useMoneyZone, useWholeMoneyInput, viewMoneyInput } from '../../../-shared/whole-money'
import { usePartyNames } from '../../../-shared/ledger/parties'
import { OpeningSheet } from '../../../-shared/ledger/opening-sheet'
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
 * Laid out like Splitwise. Money is the base register: calm, exact and never
 * optimistic. The app only tracks; it never holds anyone's money.
 */

/** Recent past sessions offered even before anything was spent on them. */
const recentSessions = 8

const recentLines = { kind: 'recent', lines: recentShown } as const
const allLines = { kind: 'all' } as const

/** How many peladas and championships with spending the summary lists. */
const scopesShown = 5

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

const noBalances: ReadonlyMap<PlayerId, Centavos> = new Map()
const noFees: readonly Fee[] = []

/**
 * The caixa's numbers come counted from the server (`groupMoney`): the whole
 * caixa for the summary and the reader's own place, and the view on screen.
 * Changing view keeps the last numbers, marked as updating, until the new
 * ones come; a first answer that fails says so and offers to ask again.
 */
function LedgerScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const search = Route.useSearch()
  const group = useGroup(groupId)
  const timeZone = useMoneyZone(groupId)
  const view = viewOfFilters(filtersOf(search))
  const wholeInput = useWholeMoneyInput(groupId)
  const whole = useGroupMoney(wholeInput)
  /*
   * No view chosen: the very question the whole caixa asked, so it is asked
   * once. A view leaves the month out: its totals are the whole caixa's.
   */
  const current = useGroupMoney(
    Object.keys(view).length === 0 ? wholeInput : viewMoneyInput(groupId, view, timeZone),
  )
  const served = useMemo(
    () =>
      whole.data === undefined || current.data === undefined
        ? undefined
        : { whole: servedMoney(groupId, whole.data), current: servedMoney(groupId, current.data) },
    [groupId, whole.data, current.data],
  )
  if (served === undefined) {
    return (
      <Screen group={group} title={intl.formatMessage({ id: 'ledger.title' })}>
        <div role="alert" className="flex flex-col items-start gap-3" data-testid="ledger-failed">
          <p>
            <FormattedMessage id="ledger.money.failed" />
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              whole.retry()
              current.retry()
            }}
            data-testid="ledger-retry"
          >
            <FormattedMessage id="historyPages.retry" />
          </Button>
        </div>
      </Screen>
    )
  }
  return (
    <LedgerBody
      groupId={groupId}
      whole={served.whole}
      current={served.current}
      updating={whole.updating || current.updating}
    />
  )
}

function LedgerBody({
  groupId,
  whole,
  current,
  updating,
}: {
  groupId: GroupId
  /** The whole caixa: the summary, the places, the reader's own position and fees. */
  whole: ServedMoney
  /** The view on screen (the whole caixa's answer when no view is chosen). */
  current: ServedMoney
  /** A newer view is on its way: these numbers are the last view's. */
  updating: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const monthName = useMonthName()
  const wide = useSplitView()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters = filtersOf(search)
  const { scope } = filters
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const allCompetitions = useGroupCompetitions(groupId)
  const allPools = usePools(groupId)
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const nameOf = usePartyNames(players, viewer)

  /* Their own, or everyone's for who manages the caixa, as the server sent them. */
  const claims = whole.claims
  const myFees = useMemo(
    () => whole.fees.filter((fee) => fee.playerId === viewer),
    [whole.fees, viewer],
  )

  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  const now = useNow()
  const today = calendarDay(Date.parse(now), timeZone)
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

  const { spentOn, pendingOn } = whole
  const seesBalances = access.sees === 'everything'

  /*
   * The days the caixa names, however old: those money was recorded against
   * or is missing in (the answer names championships and rateios there too,
   * which the device already knows), the one in view, and the latest played.
   */
  const placeIds = useMemo(() => {
    const others = new Set<string>([
      ...allCompetitions.map((competition) => competition.id),
      ...allPools.map((pool) => pool.id),
    ])
    const ids = new Set<SessionId>()
    for (const id of [...spentOn.keys(), ...pendingOn.keys()]) {
      if (!others.has(id)) ids.add(SessionId.parse(id))
    }
    if (scope.kind === 'session') ids.add(scope.id)
    return [...ids]
  }, [spentOn, pendingOn, allCompetitions, allPools, scope])
  const labels = useDayLabels(groupId, placeIds, recentSessions)
  const sessions = useMemo(() => [...labels.values()], [labels])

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

  const competitionName = useMemo(() => {
    const names = new Map<CompetitionId, string>(
      competitions.map((competition) => [competition.id, competition.name]),
    )
    return (id: CompetitionId) => names.get(id)
  }, [competitions])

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
        memberships.some((row) => row.playerId === id && billingOf(row) === 'monthly'),
      ),
    [people, memberships],
  )

  const home = scope.kind === 'home'
  const inView = current.view
  const balances = inView?.balances ?? noBalances
  const [simplify, setSimplify] = useState(false)
  /* Who owes whom pair by pair; simplifying only pays off where there are several. */
  const pairs = useMemo(() => inView?.debts ?? [], [inView])
  const plan = useMemo(
    () => (simplify && inView ? settlePlan(inView.positions) : pairs),
    [simplify, inView, pairs],
  )
  /*
   * The viewer's own place is counted as the organizers' balances are: in the
   * view, beside the view's entries and totals. A person's view is that
   * person's place in the whole caixa, so the viewer's stays the whole one.
   */
  const ownView = filters.person === undefined ? inView : whole.view
  const mine = filters.person === undefined ? inView?.positions.get(viewer) : whole.myBalance
  const myPlan = ownView?.debts ?? []
  const spent = inView?.spent ?? 0
  const { spentThisMonth, byCategory } = whole
  /* The fees unpaid in a pelada's or championship's view: paying someone there marks them paid. */
  const feesOf = useMemo(() => {
    const byPlayer = new Map<string, Fee[]>()
    for (const fee of whole.fees) {
      const here =
        (scope.kind === 'session' && fee.sessionId === scope.id) ||
        (scope.kind === 'competition' && fee.competitionId === scope.id)
      if (here) byPlayer.set(fee.playerId, [...(byPlayer.get(fee.playerId) ?? []), fee])
    }
    return (party: string): readonly Fee[] => byPlayer.get(party) ?? []
  }, [whole.fees, scope])

  /* The viewer's unpaid fees where their place is counted: a rateio holds none. */
  const myViewFees =
    scope.kind === 'session' || scope.kind === 'competition'
      ? feesOf(viewer)
      : scope.kind === 'pool'
        ? noFees
        : myFees

  const [expense, setExpense] = useState<ExpenseForm>()
  const [paying, setPaying] = useState<PaymentTarget>()
  /* The opening being set, or the standing one being corrected. */
  const [opening, setOpening] = useState<{ replaces: OpeningEntry | undefined }>()
  /* The rateio being made (`new`) or changed. */
  const [poolForm, setPoolForm] = useState<Pool | 'new'>()
  const [tab, setTab] = useState<'main' | 'balances'>('main')

  function startExpense(patch: Partial<ExpenseDraft>, replacesId?: LedgerEntryId) {
    /* A new expense belongs to the view it was started from. */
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
        payee: '',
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
  /* The day itself, its court cost with it: held, as every listed day's answers are read. */
  const targetSession = useHeldSession(target?.id)
  const targetDay = targetSession
    ? calendarDay(Date.parse(targetSession.startsAt), timeZone)
    : today
  function preset(kind: Preset | 'opening') {
    switch (kind) {
      case 'opening':
        setOpening({ replaces: undefined })
        break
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

  /* The month to charge: this one, or the next once this one is done (`groupMoney`'s `monthly`). */
  const monthlyAction: MonthlyAction | undefined = (() => {
    const fee = whole.monthly
    if (fee === undefined) return undefined
    if (fee.state === 'done') return { state: 'done', monthName: monthName(fee.period) }
    return {
      state: 'due',
      monthName: monthName(fee.period),
      onCharge: () => chargeMonthly({ groupId, period: fee.period }),
    }
  })()

  const canRecord = access.manage || access.recordOwn

  /* A link that asked for a new expense (the rail's Caixa card) opens it once, then leaves the address. */
  const asked = search.acao
  const ready = group !== undefined
  useEffect(() => {
    if (asked === undefined || !ready) return
    void navigate({ search: (previous) => ({ ...previous, acao: undefined }), replace: true })
    /* Only the request itself starts it, not later renders. */
    if (canRecord) startExpense({})
  }, [asked, ready])
  /* Only someone who sees everyone's money narrows the caixa down by person. */
  const filterPeople = seesBalances ? people : []

  /** Correct an entry: the sheet that recorded it, filled in, records the new version. */
  function edit(entry: EditableEntry) {
    if (entry.kind === 'expense') startExpense(draftOf(entry), entry.id)
    else if (entry.kind === 'opening') setOpening({ replaces: entry })
    else setPaying(editTarget(entry))
  }

  function contextOf(
    item: FeedItem,
    sessionDay: (id: SessionId) => string | undefined,
  ): string | undefined {
    if (scope.kind === 'session' || scope.kind === 'competition' || scope.kind === 'pool') {
      return undefined
    }
    /* The opening is the whole caixa's: it names no pelada or championship. */
    if (item.kind === 'payment' || item.kind === 'payments' || item.kind === 'opening') {
      return undefined
    }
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

  /* For the summary: peladas (latest first), then championships, that money was spent on. */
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

  /* What the viewer says they paid from a view belongs to it, as a payment recorded there does. */
  const claimPlace: ClaimPlace =
    scope.kind === 'session'
      ? { sessionId: scope.id }
      : scope.kind === 'competition'
        ? { competitionId: scope.id }
        : scope.kind === 'pool'
          ? { poolId: scope.id }
          : {}

  /* Counted in the view, it says so, as the organizers' balances do. */
  const mineCard = access.manage ? null : (
    <div className="flex flex-col gap-3">
      {home || filters.person !== undefined ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.scope.balancesHint" />
        </p>
      )}
      <Mine
        groupId={groupId}
        viewer={viewer}
        position={mine}
        plan={myPlan}
        access={access}
        nameOf={nameOf}
        claims={claims}
        fees={myViewFees}
        place={claimPlace}
        onPaid={setPaying}
      />
    </div>
  )

  /* Every view of the caixa shows it: what was said and waits is about the whole caixa. */
  const claimsBlock = (
    <ClaimsBlock
      claims={claims}
      viewer={viewer}
      access={access}
      nameOf={nameOf}
      now={now}
      players={players}
    />
  )

  /* One row at every width: the shortcuts shrink to their icon so nothing is left alone on a line. */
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
          options={[
            ...presets.map((each) => ({
              value: each,
              label: intl.formatMessage({ id: `ledger.quick.${each}` }),
              disabled: aboutSession.has(each) && target === undefined,
            })),
            /* Only while none stands: the standing one is corrected from its line. */
            ...(whole.opening === undefined
              ? [
                  {
                    value: 'opening' as const,
                    label: intl.formatMessage({ id: 'ledger.opening.title' }),
                  },
                ]
              : []),
          ]}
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
   * As the balances pane counts it; only where someone owed something: a
   * place's own count, else what is owed in the view.
   */
  const viewPending = (() => {
    if (!seesBalances) return undefined
    if (scope.kind === 'session' || scope.kind === 'competition' || scope.kind === 'pool') {
      return pendingOn.get(scope.id)
    }
    let owed = 0
    for (const amount of balances.values()) if (amount > 0) owed += amount
    return owed > 0 ? owed : undefined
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
            values={{ count: inView?.entries ?? 0, spent: format.money(spent) }}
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
   * As tall as the panes' title rows. A closed pane's opener sits exactly where
   * its close button was, so toggling never moves the control under the pointer.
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

  /* What every list of entries needs; each comes a page at a time, apart from the numbers. */
  const entriesProps = {
    groupId,
    zone: timeZone,
    dayOf,
    viewer,
    access,
    nameOf,
    contextOf,
    fees: whole.fees,
    onEdit: edit,
  }

  const content = home ? (
    <Dashboard
      mine={
        <>
          {wide ? null : mineCard}
          {claimsBlock}
        </>
      }
      cash={whole.cash}
      opening={whole.opening}
      onOpening={
        access.manage && whole.opening === undefined && whole.cash === 0
          ? () => {
              setOpening({ replaces: undefined })
            }
          : undefined
      }
      outstanding={whole.outstanding}
      spentThisMonth={spentThisMonth}
      monthName={monthName(thisMonth)}
      monthly={monthlyAction}
      byCategory={byCategory}
      scopes={costliest}
      recent={<Entries {...entriesProps} filters={noFilters} shown={recentLines} />}
      onScope={setScope}
    />
  ) : (
    <div className="flex flex-col gap-4">
      {wide ? null : mineCard}
      {claimsBlock}
      <FilterBar
        key={scope.kind === 'session' || scope.kind === 'competition' ? scope.id : scope.kind}
        filters={filters}
        onChange={setFilters}
        today={today}
        people={filterPeople}
        nameOf={nameOf}
        groupId={groupId}
      />
      {access.manage || seesBalances ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.hiddenNote" values={{ visibility: access.sees }} />
        </p>
      )}
      <Entries {...entriesProps} filters={filters} shown={allLines} />
    </div>
  )

  /* While another view's numbers come, these are the last view's: dimmed, never blank. */
  const busy = cn('transition-opacity', updating && 'opacity-60')
  const main = (
    <div aria-busy={updating} className={busy}>
      {content}
    </div>
  )

  /* There also while there is nothing yet to simplify: the pane keeps its shape. */
  const controls = seesBalances ? (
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
    <div aria-busy={updating} className={cn('flex min-w-0 flex-col gap-6', busy)}>
      {controls}
      {home ? null : (
        <p className="text-sm text-text-muted">
          {/* A person's balance is their position in the whole caixa, not this filter's. */}
          <FormattedMessage
            id={
              filters.person === undefined ? 'ledger.scope.balancesHint' : 'ledger.scope.personHint'
            }
          />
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
          payees={whole.payees}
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
      {opening === undefined ? null : (
        <OpeningSheet
          groupId={groupId}
          replaces={opening.replaces}
          today={today}
          onClose={() => {
            setOpening(undefined)
          }}
        />
      )}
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
    </Screen>
  )
}
