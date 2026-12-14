import {
  billingOf,
  fullName,
  calendarDay,
  defaultLedgerSettings,
  effectiveEntries,
  ledgerAccess,
  settlePlan,
  type Competition,
  type GroupId,
  type LedgerAccess,
  type LedgerEntryId,
  type LedgerView,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, ChevronDown, ListPlus, Plus } from 'lucide-react'
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import {
  coreSubject,
  cupSubject,
  daySubject,
  useAttendancesOfSessions,
  useDayLedger,
  useGroup,
  useGroupCompetitions,
  useGroupMoney,
  useMemberships,
  useNow,
  usePlayers,
  useDayLabels,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../screen'
import { useMoneyZone, useWholeMoneyInput, viewMoneyInput } from '../whole-money'
import { Balances, Tile, TileGrid } from './balances'
import { ViewControls, ViewToggle } from './controls'
import { Entries } from './entries'
import {
  ExpenseSheet,
  draftOf,
  type CompetitionChoice,
  type ExpenseDraft,
  type SessionChoice,
} from './expense-sheet'
import { noFilters, type Filters } from './filters'
import { Mine } from './mine'
import { ClaimsBlock } from './claims'
import { moneyText, type EditableEntry, type Fee, type FeedItem } from './model'
import { usePartyNames, type NameOf } from './parties'
import { PaymentSheet, editTarget, type PaymentTarget } from './payment-sheet'
import { PlannedCourt } from './planned-court'
import { servedMoney, type ServedMoney } from './served'

/*
 * The group's caixa narrowed to one pelada, championship or player, with every
 * visibility rule (architecture.md 20 "Who may do and see what").
 */

export type LedgerSubject =
  | { kind: 'session'; session: Session }
  | { kind: 'competition'; competition: Competition }
  | { kind: 'player'; playerId: PlayerId }

/** The group's players, and a pelada's guests or a championship's entrants when the ledger is about one. */
/** How many of the latest days played an expense may be put on, beside the open ones. */
const recentDays = 8
const noDays: readonly Session['id'][] = []

function ledgerSubjects(groupId: GroupId, subject: LedgerSubject) {
  switch (subject.kind) {
    case 'session':
      return [coreSubject(groupId), daySubject(subject.session.id)]
    case 'competition':
      return [coreSubject(groupId), cupSubject(subject.competition.id)]
    case 'player':
      return [coreSubject(groupId)]
  }
}

type Shortcut =
  'courtDay' | 'court' | 'goalkeeper' | 'referee' | 'food' | 'equipment' | 'prize' | 'other'

const shortcutsOf: Record<LedgerSubject['kind'], readonly Shortcut[]> = {
  session: ['courtDay', 'goalkeeper', 'referee', 'food', 'equipment', 'other'],
  competition: ['court', 'referee', 'prize', 'food', 'other'],
  player: [],
}

const shortcutLabel = {
  courtDay: 'embedded.ledger.splitCourt',
  court: 'embedded.ledger.court',
  goalkeeper: 'embedded.ledger.goalkeeper',
  referee: 'embedded.ledger.referee',
  food: 'embedded.ledger.food',
  equipment: 'embedded.ledger.equipment',
  prize: 'embedded.ledger.prize',
  other: 'embedded.ledger.otherExpense',
} as const

type ExpenseForm = { draft: ExpenseDraft; replacesId: LedgerEntryId | undefined; key: number }

export function ScopedLedger({ groupId, subject }: { groupId: GroupId; subject: LedgerSubject }) {
  const intl = useIntl()
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const players = usePlayers(ledgerSubjects(groupId, subject))
  const nameOf = usePartyNames(players, viewer)
  const personId = subject.kind === 'player' ? subject.playerId : undefined
  const seesBalances = access.sees === 'everything'
  const seesPerson = personId === undefined || personId === viewer || access.manage || seesBalances

  /* Who may not read this caixa is told so, and nothing is asked for them. */
  if (access.sees === 'none') {
    return <EmptyState title={intl.formatMessage({ id: 'embedded.ledger.none' })} />
  }
  if (!seesPerson) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'embedded.ledger.player.hidden' })}
        action={<GroupCaixaLink groupId={groupId} subject={subject} seesBalances={seesBalances} />}
      />
    )
  }
  return (
    <Suspense fallback={<ScopedSkeleton />}>
      <ScopedMoney groupId={groupId} subject={subject} access={access} nameOf={nameOf} />
    </Suspense>
  )
}

function ScopedSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true" data-testid="scoped-ledger-loading">
      <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
      <div className="h-14 animate-pulse rounded-xl bg-surface-muted" />
      <div className="h-14 animate-pulse rounded-xl bg-surface-muted" />
    </div>
  )
}

/** The caixa's own view of this pelada, championship or person. */
function viewOfSubject(subject: LedgerSubject): LedgerView {
  switch (subject.kind) {
    case 'session':
      return { scope: { kind: 'session', id: subject.session.id } }
    case 'competition':
      return { scope: { kind: 'competition', id: subject.competition.id } }
    case 'player':
      return { person: subject.playerId }
  }
}

/**
 * The numbers come counted from the server (`groupMoney`): the whole caixa for
 * the reader's own place and the unpaid fees, this view for its totals and
 * balances. The entries come a page at a time beside them. A first answer that
 * fails says so and offers to ask again.
 */
function ScopedMoney({
  groupId,
  subject,
  access,
  nameOf,
}: {
  groupId: GroupId
  subject: LedgerSubject
  access: LedgerAccess
  nameOf: NameOf
}) {
  const zone = useMoneyZone(groupId)
  const whole = useGroupMoney(useWholeMoneyInput(groupId))
  const view = useMemo(() => viewOfSubject(subject), [subject])
  const current = useGroupMoney(viewMoneyInput(groupId, view, zone))
  const served = useMemo(
    () =>
      whole.data === undefined || current.data === undefined
        ? undefined
        : { whole: servedMoney(groupId, whole.data), current: servedMoney(groupId, current.data) },
    [groupId, whole.data, current.data],
  )
  if (served === undefined) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3"
        data-testid="scoped-ledger-failed"
      >
        <p>
          <FormattedMessage id="ledger.money.failed" />
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            whole.retry()
            current.retry()
          }}
          data-testid="scoped-ledger-retry"
        >
          <FormattedMessage id="historyPages.retry" />
        </Button>
      </div>
    )
  }
  return (
    <ScopedBody
      groupId={groupId}
      subject={subject}
      access={access}
      nameOf={nameOf}
      zone={zone}
      whole={served.whole}
      current={served.current}
    />
  )
}

const noView: NonNullable<ServedMoney['view']> = {
  entries: 0,
  spent: 0,
  balances: new Map(),
  debts: [],
  positions: new Map(),
  fees: { count: 0, paid: 0, amount: 0 },
  shared: { amount: 0, people: 0 },
}

function GroupCaixaLink({
  groupId,
  subject,
  seesBalances,
}: {
  groupId: GroupId
  subject: LedgerSubject
  seesBalances: boolean
}) {
  return (
    <Link
      to="/app/grupo/$groupId/caixa"
      params={{ groupId }}
      search={
        subject.kind === 'session'
          ? { pelada: subject.session.id }
          : subject.kind === 'competition'
            ? { campeonato: subject.competition.id }
            : seesBalances
              ? { pessoa: subject.playerId }
              : {}
      }
      className={buttonClass({ variant: 'ghost', size: 'sm' })}
      data-testid="ledger-in-group"
    >
      <ArrowUpRight aria-hidden="true" className="size-4" />
      <FormattedMessage id="embedded.ledger.inGroup" />
    </Link>
  )
}

function ScopedBody({
  groupId,
  subject,
  access,
  nameOf,
  zone,
  whole,
  current,
}: {
  groupId: GroupId
  subject: LedgerSubject
  access: LedgerAccess
  nameOf: NameOf
  zone: string
  whole: ServedMoney
  current: ServedMoney
}) {
  const intl = useIntl()
  const at = useNow()
  const format = useFormat()
  const viewer = useViewer().playerId
  const players = usePlayers(ledgerSubjects(groupId, subject))
  const memberships = useMemberships(groupId)
  /* The days its expenses may be about: the open ones and the latest played. */
  const labels = useDayLabels(groupId, noDays, recentDays)
  const sessions = useMemo(() => [...labels.values()], [labels])
  const competitions = useGroupCompetitions(groupId)
  const today = calendarDay(Date.parse(at), zone)
  const dayOf = useMemo(() => (instant: string) => calendarDay(Date.parse(instant), zone), [zone])

  const sessionId = subject.kind === 'session' ? subject.session.id : undefined
  const competitionId = subject.kind === 'competition' ? subject.competition.id : undefined
  const personId = subject.kind === 'player' ? subject.playerId : undefined
  const filters: Filters = useMemo(
    () => ({
      ...noFilters,
      scope:
        sessionId !== undefined
          ? { kind: 'session', id: sessionId }
          : competitionId !== undefined
            ? { kind: 'competition', id: competitionId }
            : { kind: 'all' },
      person: personId,
    }),
    [sessionId, competitionId, personId],
  )

  /* Their own, or everyone's for who manages the caixa, as the server sent them. */
  const visibleClaims = whole.claims
  /* Only what was said about this pelada, championship or person. */
  const claims = useMemo(
    () =>
      visibleClaims.filter((claim) =>
        sessionId !== undefined
          ? claim.sessionId === sessionId
          : competitionId !== undefined
            ? claim.competitionId === competitionId
            : personId === undefined || claim.playerId === personId,
      ),
    [visibleClaims, sessionId, competitionId, personId],
  )
  const myFees = useMemo(
    () => whole.fees.filter((fee) => fee.playerId === viewer),
    [whole.fees, viewer],
  )

  const seesBalances = access.sees === 'everything'
  const served = current.view ?? noView
  const [simplify, setSimplify] = useState(false)

  /*
   * A pelada's or championship's balances count only its entries. A player's
   * are their position in the whole caixa and the debts that involve them, as
   * the server counted them for this reader.
   */
  const viewBalances = served.balances
  const pairs = served.debts
  const plan = useMemo(
    () => (personId === undefined && simplify ? settlePlan(served.positions) : pairs),
    [personId, simplify, served.positions, pairs],
  )
  const pending = useMemo(() => {
    let sum = 0
    for (const amount of viewBalances.values()) if (amount > 0) sum += amount
    return sum
  }, [viewBalances])
  /* What players still owe here, by player: the fees the whole caixa names as unpaid. */
  const feesOf = useMemo(() => {
    const byPlayer = new Map<string, Fee[]>()
    if (personId === undefined) {
      for (const fee of whole.fees) {
        const here =
          (sessionId !== undefined && fee.sessionId === sessionId) ||
          (competitionId !== undefined && fee.competitionId === competitionId)
        if (here) byPlayer.set(fee.playerId, [...(byPlayer.get(fee.playerId) ?? []), fee])
      }
    }
    return (party: string): readonly Fee[] => byPlayer.get(party) ?? []
  }, [personId, whole.fees, sessionId, competitionId])

  /* The pelada's people, so splitting its court is one tap. */
  const attendanceIds = useMemo(() => (sessionId === undefined ? [] : [sessionId]), [sessionId])
  const attendances = useAttendancesOfSessions(attendanceIds)
  const present = useMemo(
    () =>
      attendances
        .filter((row) => row.answer === 'in' && row.present !== false)
        .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
        .map((row) => row.playerId),
    [attendances],
  )
  const sessionChoices: SessionChoice[] = useMemo(() => {
    if (subject.kind !== 'session') {
      return sessions
        .filter((session) => session.status !== 'cancelled')
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .slice(0, recentDays)
        .map((session) => ({
          id: session.id,
          label: format.shortDay(session.startsAt),
          present: [],
        }))
    }
    return [{ id: subject.session.id, label: format.shortDay(subject.session.startsAt), present }]
  }, [subject, sessions, present, format])
  const competitionChoices: CompetitionChoice[] = useMemo(
    () => competitions.map((competition) => ({ id: competition.id, label: competition.name })),
    [competitions],
  )
  const competitionName = useMemo(() => {
    const names = new Map(competitions.map((competition) => [competition.id, competition.name]))
    return (id: Competition['id']) => names.get(id)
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
  /*
   * The viewer's own place here is counted as the organizers' balances are:
   * the pelada's or championship's entries alone. On their own page it is
   * their place in the whole caixa.
   */
  const ownHere = personId === undefined
  const myPlan = ownHere ? served.debts : (whole.view?.debts ?? [])

  const [expense, setExpense] = useState<ExpenseForm>()
  const [paying, setPaying] = useState<PaymentTarget>()
  const [tab, setTab] = useState<'activity' | 'balances'>('activity')
  const canRecord = (access.manage || access.recordOwn) && subject.kind !== 'player'

  const subjectDay =
    subject.kind === 'session' ? calendarDay(Date.parse(subject.session.startsAt), zone) : today
  function startExpense(patch: Partial<ExpenseDraft>, replacesId?: LedgerEntryId) {
    setExpense({
      key: Date.now(),
      replacesId,
      draft: {
        category: 'other',
        title: '',
        amount: '',
        date: subjectDay,
        sessionId,
        competitionId,
        poolId: undefined,
        period: undefined,
        paidBy: access.manage ? 'pot' : viewer,
        payee: '',
        method: 'equal',
        selected: access.manage ? [] : [viewer],
        amounts: {},
        units: {},
        note: '',
        attachments: [],
        ...patch,
      },
    })
  }
  function shortcut(kind: Shortcut) {
    switch (kind) {
      case 'courtDay': {
        const cost = subject.kind === 'session' ? subject.session.courtCost : 0
        startExpense({
          category: 'court',
          amount: cost > 0 ? moneyText(cost) : '',
          selected: present,
        })
        break
      }
      case 'court':
        startExpense({ category: 'court', selected: ['pot'] })
        break
      case 'goalkeeper':
        startExpense({ category: 'goalkeeper', selected: ['pot'] })
        break
      case 'referee':
        startExpense({ category: 'referee', selected: ['pot'] })
        break
      /* A pelada's resenha is shared by who went; a championship's, chosen by hand. */
      case 'food':
        startExpense({ category: 'food', selected: present })
        break
      case 'equipment':
        startExpense({ category: 'equipment', selected: ['pot'] })
        break
      case 'prize':
        startExpense({
          category: 'equipment',
          title: intl.formatMessage({ id: 'embedded.ledger.prize' }),
          selected: ['pot'],
        })
        break
      case 'other':
        startExpense({})
        break
    }
  }

  function edit(entry: EditableEntry) {
    /* The opening is the whole caixa's: a pelada's or championship's view never shows it. */
    if (entry.kind === 'opening') return
    if (entry.kind === 'expense') startExpense(draftOf(entry), entry.id)
    else setPaying(editTarget(entry))
  }

  function contextOf(
    item: FeedItem,
    sessionDay: (id: Session['id']) => string | undefined,
  ): string | undefined {
    /* Only a player's caixa mixes peladas and championships: name where each entry belongs. */
    if (subject.kind !== 'player') return undefined
    /* The opening is the whole caixa's: it names no pelada or championship. */
    if (item.kind === 'payment' || item.kind === 'payments' || item.kind === 'opening') {
      return undefined
    }
    const entry = item.kind === 'expense' ? item.entry : item.entries[0]
    if (entry?.competitionId !== undefined) return competitionName(entry.competitionId)
    if (item.kind === 'expense' && entry?.sessionId !== undefined) {
      return sessionDay(entry.sessionId)
    }
    return undefined
  }

  const shortcuts = canRecord && access.manage ? shortcutsOf[subject.kind] : []
  /*
   * One row at every width: the shortcuts shrink to their icon where the caixa
   * is narrow, so nothing is left alone on a line of its own.
   */
  const actions = canRecord ? (
    <div className="flex min-w-0 flex-1 items-center gap-2 @xl:flex-none">
      <Button
        size="sm"
        className="min-w-0 flex-1 px-3 whitespace-nowrap max-md:min-h-11 @sm:px-4 @lg:flex-none"
        data-testid="scoped-add-expense"
        onClick={() => {
          startExpense({})
        }}
      >
        <Plus aria-hidden="true" className="size-4 @max-sm:hidden" />
        <FormattedMessage id="ledger.addExpense" />
      </Button>
      {seesBalances || access.recordOwn ? (
        <Button
          variant="secondary"
          size="sm"
          className="min-w-0 flex-1 px-3 whitespace-nowrap max-md:min-h-11 @sm:px-4 @lg:flex-none"
          data-testid="scoped-settle-up"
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
      {shortcuts.length > 0 ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'ledger.shortcuts' })}
          testId="scoped-shortcut"
          align="end"
          value={undefined}
          options={shortcuts.map((each) => ({
            value: each,
            label: intl.formatMessage({ id: shortcutLabel[each] }),
          }))}
          onValueChange={shortcut}
          trigger={
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 px-3 max-md:min-h-11 max-md:min-w-11"
              data-testid="scoped-shortcuts"
            >
              <ListPlus aria-hidden="true" className="size-4 @md:hidden" />
              <span className="@max-md:sr-only">
                <FormattedMessage id="ledger.shortcuts" />
              </span>
              <ChevronDown aria-hidden="true" className="size-4 @max-md:hidden" />
            </Button>
          }
        />
      ) : null}
    </div>
  ) : null

  const { spent, fees, shared } = served
  const personBalance = personId === undefined ? undefined : (viewBalances.get(personId) ?? 0)
  const tiles =
    personId === undefined ? (
      <TileGrid
        testId="scoped-ledger-tiles"
        tiles={[
          <Tile
            key="spent"
            label={intl.formatMessage({ id: 'embedded.ledger.spent' })}
            value={format.money(spent)}
          />,
          ...(shared.people === 0
            ? []
            : [
                <Tile
                  key="perHead"
                  label={intl.formatMessage({ id: 'embedded.ledger.perHead' })}
                  value={format.money(Math.round(shared.amount / shared.people))}
                  hint={intl.formatMessage(
                    { id: 'embedded.ledger.perHead.detail' },
                    { count: shared.people },
                  )}
                />,
              ]),
          ...(seesBalances
            ? [
                <Tile
                  key="charged"
                  label={intl.formatMessage({ id: 'embedded.ledger.charged' })}
                  value={format.money(fees.amount)}
                  {...(fees.count === 0
                    ? {}
                    : {
                        hint: intl.formatMessage(
                          { id: 'embedded.ledger.fees.detail' },
                          { paid: fees.paid, total: fees.count },
                        ),
                      })}
                />,
                <Tile
                  key="pending"
                  label={intl.formatMessage({ id: 'embedded.ledger.pending' })}
                  value={format.money(pending)}
                  tone={pending > 0 ? 'warning' : 'positive'}
                />,
              ]
            : []),
        ]}
      />
    ) : (
      <TileGrid
        testId="scoped-ledger-tiles"
        tiles={[
          <Tile
            key="position"
            label={intl.formatMessage({ id: 'embedded.ledger.position' })}
            value={
              personBalance === undefined || personBalance === 0
                ? intl.formatMessage({ id: 'embedded.ledger.position.even' })
                : personBalance > 0
                  ? intl.formatMessage(
                      { id: 'embedded.ledger.position.owes' },
                      { amount: format.money(personBalance) },
                    )
                  : intl.formatMessage(
                      { id: 'embedded.ledger.position.owed' },
                      { amount: format.money(Math.abs(personBalance)) },
                    )
            }
            tone={
              personBalance === undefined || personBalance === 0
                ? 'positive'
                : personBalance > 0
                  ? 'warning'
                  : 'neutral'
            }
          />,
          <Tile
            key="fees"
            label={intl.formatMessage({ id: 'embedded.ledger.fees' })}
            value={intl.formatMessage(
              { id: 'embedded.ledger.fees.detail' },
              { paid: fees.paid, total: fees.count },
            )}
            tone={fees.paid < fees.count ? 'warning' : 'neutral'}
          />,
          <Tile
            key="spent"
            label={intl.formatMessage({ id: 'embedded.ledger.spent' })}
            value={format.money(spent)}
          />,
        ]}
      />
    )

  const emptyHint =
    subject.kind === 'session'
      ? 'embedded.ledger.empty.session'
      : subject.kind === 'competition'
        ? 'embedded.ledger.empty.competition'
        : 'embedded.ledger.empty.player'
  /* The entries; under a pelada's planned court, an empty list says nothing more. */
  function entries(planned: boolean) {
    return (
      <Entries
        groupId={groupId}
        filters={filters}
        zone={zone}
        dayOf={dayOf}
        viewer={viewer}
        access={access}
        nameOf={nameOf}
        contextOf={contextOf}
        fees={whole.fees}
        onEdit={edit}
        shown={{ kind: 'all' }}
        empty={
          planned
            ? 'none'
            : {
                title: intl.formatMessage({ id: 'embedded.ledger.empty' }),
                description: intl.formatMessage({ id: emptyHint }),
              }
        }
      />
    )
  }
  const activity = (
    <Section title={intl.formatMessage({ id: 'embedded.ledger.activity' })}>
      {access.manage || seesBalances ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.hiddenNote" values={{ visibility: access.sees }} />
        </p>
      )}
      {subject.kind === 'session' && access.sees !== 'own' ? (
        <Suspense fallback={entries(false)}>
          <DayActivity
            groupId={groupId}
            session={subject.session}
            viewer={viewer}
            present={present}
            onRecord={
              shortcuts.includes('courtDay')
                ? () => {
                    shortcut('courtDay')
                  }
                : undefined
            }
            entries={entries}
          />
        </Suspense>
      ) : (
        entries(false)
      )}
    </Section>
  )

  /*
   * Shown while it changes something: based on the pairs before simplifying,
   * so turning it on never hides what turns it off.
   */
  const controls =
    seesBalances && personId === undefined && pairs.length > 1 ? (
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

  /* Who owes whom here; a member who does not see everyone's money gets their own instead. */
  const side = seesBalances ? (
    <Section
      title={intl.formatMessage({ id: 'ledger.view.balances' })}
      {...(controls === null ? {} : { action: controls })}
    >
      <Balances
        balances={viewBalances}
        plan={plan}
        players={players}
        access={access}
        nameOf={nameOf}
        feesOf={feesOf}
        onPay={setPaying}
      />
    </Section>
  ) : personId === undefined || personId === viewer ? (
    <Mine
      groupId={groupId}
      viewer={viewer}
      position={ownHere ? served.positions.get(viewer) : whole.myBalance}
      plan={myPlan}
      access={access}
      nameOf={nameOf}
      claims={visibleClaims}
      fees={ownHere ? feesOf(viewer) : myFees}
      place={
        sessionId !== undefined
          ? { sessionId }
          : competitionId !== undefined
            ? { competitionId }
            : {}
      }
      onPaid={setPaying}
    />
  ) : null

  /*
   * A pelada's caixa goes straight to its numbers: its tab already says where
   * it is, and the rail leads to the group's caixa.
   */
  const intro =
    subject.kind === 'session' ? null : (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1 text-sm text-text-muted">
          <p>
            {subject.kind === 'player' ? (
              <FormattedMessage
                id="embedded.ledger.player.hint"
                values={{ name: nameOf(subject.playerId) }}
              />
            ) : (
              <FormattedMessage id="embedded.ledger.competition.hint" />
            )}
          </p>
          <p className="text-xs">
            <FormattedMessage id="ledger.noCustody" />
          </p>
        </div>
        <GroupCaixaLink groupId={groupId} subject={subject} seesBalances={seesBalances} />
      </div>
    )

  return (
    <div className="@container flex flex-col gap-6" data-testid="scoped-ledger">
      {intro}
      {actions}
      <ClaimsBlock
        claims={claims}
        viewer={viewer}
        access={access}
        nameOf={nameOf}
        now={at}
        players={players}
        quiet
      />
      {tiles}
      {/* Side by side where the caixa itself is wide (a panel beside it narrows it). */}
      {side === null ? (
        activity
      ) : (
        <>
          <div className="@3xl:hidden">
            <Segmented
              label={intl.formatMessage({ id: 'ledger.views' })}
              value={tab}
              onValueChange={setTab}
              options={[
                {
                  value: 'activity',
                  label: intl.formatMessage({ id: 'embedded.ledger.activity' }),
                },
                { value: 'balances', label: intl.formatMessage({ id: 'ledger.view.balances' }) },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 items-start gap-8 @3xl:grid-cols-5">
            <div
              className={
                tab === 'activity'
                  ? 'min-w-0 @3xl:col-span-3'
                  : 'min-w-0 @max-3xl:hidden @3xl:col-span-3'
              }
            >
              {activity}
            </div>
            <div
              className={
                tab === 'balances'
                  ? 'min-w-0 @3xl:col-span-2'
                  : 'min-w-0 @max-3xl:hidden @3xl:col-span-2'
              }
            >
              {side}
            </div>
          </div>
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
          pools={[]}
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
          people={people}
          access={access}
          viewer={viewer}
          nameOf={nameOf}
          poolId={undefined}
          sessionId={sessionId}
          competitionId={competitionId}
        />
      ) : null}
    </div>
  )
}

/**
 * A pelada's entries, and above them the price set when it was marked, until
 * its court expense stands. Whether it stands is read from the day's own
 * slice of the caixa (`useDayLedger`, which the pelada's other screens read
 * too), not from the page on screen, so it never shows twice.
 */
function DayActivity({
  groupId,
  session,
  viewer,
  present,
  onRecord,
  entries,
}: {
  groupId: GroupId
  session: Session
  viewer: PlayerId
  present: readonly PlayerId[]
  onRecord: (() => void) | undefined
  entries: (planned: boolean) => ReactNode
}) {
  const day = useDayLedger(groupId, session.id, viewer)
  const planned = useMemo(() => {
    if (session.status === 'cancelled' || session.courtCost <= 0) return undefined
    const recorded = effectiveEntries(day).some(
      (entry) =>
        entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
    )
    return recorded ? undefined : session.courtCost
  }, [day, session])
  return (
    <>
      {planned === undefined ? null : (
        <PlannedCourt amount={planned} among={present} viewer={viewer} onRecord={onRecord} />
      )}
      {entries(planned !== undefined)}
    </>
  )
}
