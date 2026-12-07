import {
  fullName,
  balances as balancesOf,
  calendarDay,
  defaultLedgerSettings,
  effectiveEntries,
  ledgerAccess,
  pairwiseDebts,
  paidCharges,
  positions,
  settlePlan,
  type ChargeEntry,
  type Competition,
  type GroupId,
  type LedgerEntryId,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, ChevronDown, ListPlus, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import {
  useAttendancesOfSessions,
  useGroup,
  useGroupCompetitions,
  useLedger,
  useMemberships,
  useNow,
  usePlayers,
  useSessions,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../screen'
import { Balances, Tile, TileGrid } from './balances'
import { ViewControls, ViewToggle } from './controls'
import { useDescribe } from './describe'
import { EntryMenu } from './entry-menu'
import { EntrySheet } from './entry-sheet'
import {
  ExpenseSheet,
  draftOf,
  type CompetitionChoice,
  type ExpenseDraft,
  type SessionChoice,
} from './expense-sheet'
import { Feed } from './feed'
import { entriesIn } from './entries-in'
import { noFilters, type Filters } from './filters'
import { Mine } from './mine'
import { feedOf, moneyText, visibleTo, type EditableEntry, type FeedItem } from './model'
import { usePartyNames } from './parties'
import { PaymentSheet, editTarget, type PaymentTarget } from './payment-sheet'
import { PlannedCourt } from './planned-court'
import { viewTotals } from './totals'

/*
 * The caixa of one pelada, one championship or one player, inside their own
 * pages. The same entries, projections and sheets as the group's caixa, only
 * narrowed: what was spent and charged there, who owes whom for it, and every
 * entry. Money stays in the base register and is confirmed first, and every
 * visibility rule of the group's caixa holds here.
 */

/** Whose caixa this is. */
export type LedgerSubject =
  | { kind: 'session'; session: Session }
  | { kind: 'competition'; competition: Competition }
  | { kind: 'player'; playerId: PlayerId }

/** Shortcuts that make sense where the subject is. */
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
  const at = useNow()
  const format = useFormat()
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const ledger = useLedger(groupId)
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const sessions = useSessions(groupId)
  const competitions = useGroupCompetitions(groupId)
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const nameOf = usePartyNames(players, viewer)
  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  const today = calendarDay(Date.parse(at), timeZone)
  const dayOf = useMemo(
    () => (instant: string) => calendarDay(Date.parse(instant), timeZone),
    [timeZone],
  )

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

  /* Who sees whose money: the group's rules, unchanged. */
  const seesBalances = access.sees === 'everything'
  const seesPerson = personId === undefined || personId === viewer || access.manage || seesBalances

  const inView = useMemo(() => entriesIn(ledger, filters, dayOf), [ledger, filters, dayOf])
  const paid = useMemo(() => paidCharges(ledger), [ledger])
  const paidIds = useMemo(() => new Set(paid.keys()), [paid])
  const feed = useMemo(() => feedOf(inView, viewer, access, dayOf), [inView, viewer, access, dayOf])
  const [simplify, setSimplify] = useState(false)

  /*
   * A pelada's or championship's balances count only its entries. A player's
   * are their position in the whole caixa and the debts that involve them.
   */
  const viewBalances = useMemo(() => {
    if (personId === undefined) return balancesOf(inView)
    const own = balancesOf(effectiveEntries(ledger)).get(personId)
    return new Map(own === undefined ? [] : [[personId, own]])
  }, [personId, inView, ledger])
  /* Who owes whom pair by pair; simplifying only pays off where there are several. */
  const pairs = useMemo(() => pairwiseDebts(inView), [inView])
  const plan = useMemo(() => {
    if (personId === undefined) {
      return simplify ? settlePlan(positions(inView)) : pairs
    }
    return pairwiseDebts(effectiveEntries(ledger)).filter(
      (each) => each.from === personId || each.to === personId,
    )
  }, [personId, simplify, inView, pairs, ledger])

  /*
   * The numbers come from what this person may see, so a total never tells a
   * member more than the list does: who has not paid is for who sees everyone.
   */
  const seen = useMemo(() => inView.filter(visibleTo(viewer, access)), [inView, viewer, access])
  const totals = useMemo(() => viewTotals(seen, viewBalances, paid), [seen, viewBalances, paid])
  const { spent, charges, charged, feesPaid, pending, shared, sharers } = totals
  const unpaidFees = useMemo(
    () => (personId === undefined ? charges.filter((entry) => !paid.has(entry.id)) : []),
    [personId, charges, paid],
  )
  const feesOf = useMemo(() => {
    const byPlayer = new Map<string, ChargeEntry[]>()
    for (const fee of unpaidFees) {
      byPlayer.set(fee.playerId, [...(byPlayer.get(fee.playerId) ?? []), fee])
    }
    return (party: string): readonly ChargeEntry[] => byPlayer.get(party) ?? []
  }, [unpaidFees])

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
  /*
   * The price set when the pelada was marked, until its court expense stands:
   * finishing the day records it among those present. Read from the whole
   * ledger, not what this viewer sees, so it never shows twice.
   */
  const plannedCourt = useMemo(() => {
    if (subject.kind !== 'session') return undefined
    const { session } = subject
    if (session.status === 'cancelled' || session.courtCost <= 0) return undefined
    const recorded = effectiveEntries(ledger).some(
      (entry) =>
        entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
    )
    return recorded ? undefined : session.courtCost
  }, [subject, ledger])
  const sessionChoices: SessionChoice[] = useMemo(() => {
    if (subject.kind !== 'session') {
      /* Elsewhere any recent pelada of the group may be named. */
      return sessions
        .filter((session) => session.status !== 'cancelled')
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .slice(0, 8)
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
  const sessionDay = useMemo(() => {
    const days = new Map(sessions.map((session) => [session.id, format.shortDay(session.startsAt)]))
    return (id: Session['id']) => days.get(id)
  }, [sessions, format])
  const competitionName = useMemo(() => {
    const names = new Map(competitions.map((competition) => [competition.id, competition.name]))
    return (id: Competition['id']) => names.get(id)
  }, [competitions])
  const describe = useDescribe(nameOf, sessionDay)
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
  const mine = useMemo(() => positions(ledger).get(viewer), [ledger, viewer])
  const myPlan = useMemo(() => pairwiseDebts(ledger), [ledger])

  const [expense, setExpense] = useState<ExpenseForm>()
  const [paying, setPaying] = useState<PaymentTarget>()
  const [openKey, setOpenKey] = useState<string>()
  const [tab, setTab] = useState<'activity' | 'balances'>('activity')
  const open = feed.find((item) => item.key === openKey)
  const canRecord = (access.manage || access.recordOwn) && subject.kind !== 'player'

  const subjectDay =
    subject.kind === 'session' ? calendarDay(Date.parse(subject.session.startsAt), timeZone) : today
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

  /** Correct an entry: the sheet that recorded it, filled in, records the new version. */
  function edit(entry: EditableEntry) {
    if (entry.kind === 'expense') startExpense(draftOf(entry), entry.id)
    else setPaying(editTarget(entry))
  }

  function contextOf(item: FeedItem): string | undefined {
    /* Only a player's caixa mixes peladas and championships: name where each entry belongs. */
    if (subject.kind !== 'player') return undefined
    if (item.kind === 'payment' || item.kind === 'payments') return undefined
    const entry = item.kind === 'expense' ? item.entry : item.entries[0]
    if (entry?.competitionId !== undefined) return competitionName(entry.competitionId)
    if (item.kind === 'expense' && entry?.sessionId !== undefined) {
      return sessionDay(entry.sessionId)
    }
    return undefined
  }

  const groupCaixa = (
    <Link
      to="/app/grupo/$groupId/caixa"
      params={{ groupId }}
      search={
        sessionId !== undefined
          ? { pelada: sessionId }
          : competitionId !== undefined
            ? { campeonato: competitionId }
            : personId !== undefined && seesBalances
              ? { pessoa: personId }
              : {}
      }
      className={buttonClass({ variant: 'ghost', size: 'sm' })}
      data-testid="ledger-in-group"
    >
      <ArrowUpRight aria-hidden="true" className="size-4" />
      <FormattedMessage id="embedded.ledger.inGroup" />
    </Link>
  )

  if (access.sees === 'none') {
    return <EmptyState title={intl.formatMessage({ id: 'embedded.ledger.none' })} />
  }
  if (!seesPerson) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'embedded.ledger.player.hidden' })}
        action={groupCaixa}
      />
    )
  }

  const shortcuts = canRecord && access.manage ? shortcutsOf[subject.kind] : []
  /*
   * One row at every width: the two main actions share it and the shortcuts
   * shrink to their icon where the caixa is narrow, so nothing is left alone
   * on a line of its own.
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
          ...(sharers === 0
            ? []
            : [
                <Tile
                  key="perHead"
                  label={intl.formatMessage({ id: 'embedded.ledger.perHead' })}
                  value={format.money(Math.round(shared / sharers))}
                  hint={intl.formatMessage(
                    { id: 'embedded.ledger.perHead.detail' },
                    { count: sharers },
                  )}
                />,
              ]),
          ...(seesBalances
            ? [
                <Tile
                  key="charged"
                  label={intl.formatMessage({ id: 'embedded.ledger.charged' })}
                  value={format.money(charged)}
                  {...(charges.length === 0
                    ? {}
                    : {
                        hint: intl.formatMessage(
                          { id: 'embedded.ledger.fees.detail' },
                          { paid: feesPaid, total: charges.length },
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
              { paid: feesPaid, total: charges.length },
            )}
            tone={feesPaid < charges.length ? 'warning' : 'neutral'}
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
  /* What the pot will spend shows to whoever sees its spending. */
  const showsPlanned = plannedCourt !== undefined && access.sees !== 'own'
  const activity = (
    <Section title={intl.formatMessage({ id: 'embedded.ledger.activity' })}>
      {access.manage || seesBalances ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.hiddenNote" values={{ visibility: access.sees }} />
        </p>
      )}
      {showsPlanned ? (
        <PlannedCourt
          amount={plannedCourt}
          among={present}
          viewer={viewer}
          onRecord={
            shortcuts.includes('courtDay')
              ? () => {
                  shortcut('courtDay')
                }
              : undefined
          }
        />
      ) : null}
      {feed.length === 0 ? (
        showsPlanned ? null : (
          <EmptyState
            title={intl.formatMessage({ id: 'embedded.ledger.empty' })}
            description={intl.formatMessage({ id: emptyHint })}
          />
        )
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
    </Section>
  )

  /*
   * How the balances read, beside their title, where it acts. Shown while it
   * changes something: based on the pairs before simplifying, so turning it
   * on never hides what turns it off.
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
      viewer={viewer}
      position={mine}
      plan={myPlan}
      access={access}
      nameOf={nameOf}
      onPaid={setPaying}
    />
  ) : null

  /*
   * A championship's and a player's caixa say what they hold and lead to the
   * group's. A pelada's goes straight to its numbers: its tab already says
   * where it is, and the rail leads to the group's caixa.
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
        {groupCaixa}
      </div>
    )

  return (
    <div className="@container flex flex-col gap-6" data-testid="scoped-ledger">
      {intro}
      {actions}
      {tiles}
      {/* Side by side where the caixa itself is wide (a panel beside it narrows it); else it switches between the list and the balances. */}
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
    </div>
  )
}
