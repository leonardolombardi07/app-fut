import {
  billingOf,
  calendarDay,
  defaultLedgerSettings,
  fullName,
  ledgerAccess,
  type Session,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import {
  coreSubject,
  daySubject,
  useAttendancesOfSessions,
  useGroup,
  useGroupMoneyUnwaited,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ExpenseSheet, type ExpenseDraft } from '../../../-shared/ledger/expense-sheet'
import { usePartyNames } from '../../../-shared/ledger/parties'
import { useWholeMoneyInput } from '../../../-shared/whole-money'

/**
 * It reads what the sheet needs the way the pelada's caixa (`ScopedLedger`) does, kept
 * apart rather than shared: the caixa's screen derives much more from the same
 * reads, and the sheet is only mounted while open.
 */
export function QuickExpense({ session, onClose }: { session: Session; onClose: () => void }) {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = session
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const players = usePlayers([daySubject(session.id), coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const nameOf = usePartyNames(players, viewer)
  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  /* Earlier payees are a suggestion: the sheet does not wait for them. */
  const payees = useGroupMoneyUnwaited(useWholeMoneyInput(groupId))?.payees ?? []

  /* Who came, so dividing among them is one tap. */
  const attendanceIds = useMemo(() => [session.id], [session.id])
  const attendances = useAttendancesOfSessions(attendanceIds)
  const present = useMemo(
    () =>
      attendances
        .filter((row) => row.answer === 'in' && row.present !== false)
        .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
        .map((row) => row.playerId),
    [attendances],
  )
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
  const sessions = useMemo(
    () => [{ id: session.id, label: format.shortDay(session.startsAt), present }],
    [session.id, session.startsAt, format, present],
  )

  /* The same blank expense as the pelada's caixa starts, already about this day. */
  const initial: ExpenseDraft = {
    category: 'other',
    title: '',
    amount: '',
    date: calendarDay(Date.parse(session.startsAt), timeZone),
    sessionId: session.id,
    competitionId: undefined,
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
  }

  return (
    <ExpenseSheet
      open
      onClose={onClose}
      groupId={groupId}
      initial={initial}
      replacesId={undefined}
      candidates={people}
      monthly={monthly}
      sessions={sessions}
      competitions={[]}
      pools={[]}
      payees={payees}
      access={access}
      viewer={viewer}
      nameOf={nameOf}
    />
  )
}
