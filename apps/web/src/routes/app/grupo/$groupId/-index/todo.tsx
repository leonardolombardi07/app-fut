import {
  awaiting,
  calendarDay,
  chargedPeriods,
  isPlayerCall,
  takesPrice,
  summarize,
  type Group,
  type GroupId,
  type LedgerAccess,
  type LedgerEntry,
  type Membership,
  type PlayerId,
  hasVoted,
  type Poll,
  type Roster,
  type Session,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  CheckCircle2,
  ClipboardList,
  Megaphone,
  UserPlus,
  Vote,
  type LucideIcon,
} from 'lucide-react'
import { CompetitionsIcon, LedgerIcon } from '../../../-shared/destination-icons'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { now, useCompetitions, useMatches, useOpenCalls } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { headerLinkClass } from './header-links'
import { Section } from '../../../-shared/screen'
import { homeSections } from '../../../-shared/home-sections'
import { useMonthName } from '../../../-shared/ledger/describe'

/** One thing that needs the person, and where it is done. */
type Todo = {
  id: string
  icon: LucideIcon
  text: string
  action: MessageKey
  link: Pick<LinkProps, 'to' | 'params' | 'search'>
  /** Money owed is told calmly but stands out; the rest is plain. */
  tone: 'plain' | 'money'
}

const day = 24 * 60 * 60 * 1000

/**
 * Everything waiting on the person in this group, derived from the data and
 * never stored: a list that empties itself as things get done. Each item says
 * what it is and leads to where it is done; only what the person may act on
 * is listed, so a player's list is short and an organizer's is their desk.
 */
export function useTodos({
  group,
  viewerId,
  can,
  access,
  next,
  roster,
  unrecorded,
  memberships,
  ledger,
  lastPoll,
  lastSession,
  keeper,
}: {
  group: Group
  viewerId: PlayerId
  can: (action: 'session.manage' | 'call.manage' | 'competition.manage') => boolean
  access: LedgerAccess
  next: Session | undefined
  roster: Roster | undefined
  /** A pelada that started and was never closed. */
  unrecorded: Session | undefined
  memberships: readonly Membership[]
  ledger: readonly LedgerEntry[]
  /** The best-player poll of the last finished pelada, if still open. */
  lastPoll: Poll | undefined
  lastSession: Session | undefined
  /** A goalkeeper's own card lists offers for the goal: they are not repeated here. */
  keeper: boolean
}): Todo[] {
  const intl = useIntl()
  const format = useFormat()
  const monthName = useMonthName()
  const calls = useOpenCalls()
  const competitions = useCompetitions()
  const matches = useMatches()

  return useMemo(() => {
    const todos: Todo[] = []
    const at = Date.parse(now())
    const groupId = group.id

    /* What the person owes has its own banner at the top of the home; here, what the group is owed. */
    if (access.sees === 'everything') {
      const summary = summarize(ledger)
      if (summary.outstanding > 0) {
        todos.push({
          id: 'owed',
          icon: LedgerIcon,
          text: intl.formatMessage(
            { id: 'home.todo.owed' },
            { amount: format.money(summary.outstanding), count: summary.debtors },
          ),
          action: 'home.owed.action',
          link: { to: '/app/grupo/$groupId/caixa', params: { groupId } },
          tone: 'money',
        })
      }
    }
    if (access.manage && group.monthlyFee > 0) {
      const month = calendarDay(at, intl.timeZone ?? 'America/Sao_Paulo').slice(0, 7)
      const someoneMonthly = memberships.some((row) => row.billing === 'monthly')
      if (someoneMonthly && !chargedPeriods(ledger).has(month)) {
        todos.push({
          id: 'monthly',
          icon: LedgerIcon,
          text: intl.formatMessage({ id: 'home.todo.monthly' }, { month: monthName(month) }),
          action: 'home.todo.monthly.action',
          link: { to: '/app/grupo/$groupId/caixa', params: { groupId } },
          tone: 'money',
        })
      }
    }

    if (can('session.manage') && unrecorded) {
      todos.push({
        id: 'unrecorded',
        icon: ClipboardList,
        text: intl.formatMessage(
          { id: 'home.todo.unrecorded' },
          { date: format.date(unrecorded.startsAt) },
        ),
        action: 'home.unrecorded.action',
        link: { to: '/app/pelada/$sessionId/partidas', params: { sessionId: unrecorded.id } },
        tone: 'plain',
      })
    }

    /* The next pelada, while there is still time to fill it: a week to answer, three days to recruit. */
    if (can('session.manage') && next && roster && next.status === 'scheduled') {
      const until = Date.parse(next.startsAt) - at
      const answered = new Set(
        [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
      )
      const silent = memberships.filter(
        (row) => row.role !== 'guest' && !answered.has(row.playerId),
      ).length
      const shortDay = format.shortDay(next.startsAt)
      if (silent > 0 && until < 7 * day) {
        todos.push({
          id: 'unanswered',
          icon: Megaphone,
          text: intl.formatMessage(
            { id: 'home.todo.unanswered' },
            { count: silent, day: shortDay },
          ),
          action: 'home.todo.unanswered.action',
          link: { to: '/app/pelada/$sessionId', params: { sessionId: next.id } },
          tone: 'plain',
        })
      }
      /* A booked keeper plays on top of the places: only the others fill them. */
      const spots =
        next.capacity === undefined
          ? 0
          : next.capacity - roster.confirmed.filter((row) => row.booked === undefined).length
      if (spots > 0 && until < 3 * day && can('call.manage')) {
        todos.push({
          id: 'spots',
          icon: UserPlus,
          text: intl.formatMessage({ id: 'home.todo.spots' }, { count: spots, day: shortDay }),
          action: 'home.todo.spots.action',
          link: { to: '/app/descobrir', search: { aba: 'reforcos' } },
          tone: 'plain',
        })
      }
    }

    /* Applications only the organizers can answer, and invitations only the person can. */
    if (can('call.manage')) {
      const waiting = calls
        .filter((call) => call.groupId === groupId && call.status === 'open')
        .reduce(
          (sum, call) =>
            sum +
            call.applications.filter((application) => awaiting(application) === 'group').length,
          0,
        )
      if (waiting > 0) {
        todos.push({
          id: 'applicants',
          icon: UserPlus,
          text: intl.formatMessage({ id: 'home.todo.applicants' }, { count: waiting }),
          action: 'home.todo.applicants.action',
          link: { to: '/app/descobrir', search: { aba: 'reforcos' } },
          tone: 'plain',
        })
      }
    }
    const invited = calls.filter(
      (call) =>
        call.status === 'open' &&
        isPlayerCall(call) &&
        !(keeper && takesPrice(call)) &&
        call.applications.some(
          (application) => application.playerId === viewerId && awaiting(application) === 'player',
        ),
    ).length
    if (invited > 0) {
      todos.push({
        id: 'invited',
        icon: UserPlus,
        text: intl.formatMessage({ id: 'home.todo.invited' }, { count: invited }),
        action: 'home.todo.invited.action',
        link: { to: '/app/descobrir' },
        tone: 'plain',
      })
    }

    /* Championship games whose time has passed with no result: the table waits on them. */
    if (can('competition.manage')) {
      const running = new Map(
        competitions
          .filter(
            (competition) => competition.groupId === groupId && competition.status === 'running',
          )
          .map((competition) => [competition.id, competition]),
      )
      const late = matches.filter((match) => {
        if (match.context.kind !== 'competition') return false
        if (!running.has(match.context.competitionId)) return false
        if (match.context.shelved === true || match.context.postponed !== undefined) return false
        if (match.status !== 'scheduled' && match.status !== 'live') return false
        return match.scheduledAt !== undefined && Date.parse(match.scheduledAt) < at - day / 12
      })
      const first = late[0]
      if (first?.context.kind === 'competition') {
        todos.push({
          id: 'results',
          icon: CompetitionsIcon,
          text: intl.formatMessage({ id: 'home.todo.results' }, { count: late.length }),
          action: 'home.todo.results.action',
          link: {
            to: '/app/campeonatos/$competitionId/jogos',
            params: { competitionId: first.context.competitionId },
          },
          tone: 'plain',
        })
      }
    }

    if (lastPoll && lastSession && lastPoll.status === 'open' && !hasVoted(lastPoll, viewerId)) {
      todos.push({
        id: 'vote',
        icon: Vote,
        text: intl.formatMessage(
          { id: 'home.todo.vote' },
          { day: format.shortDay(lastSession.startsAt) },
        ),
        action: 'home.todo.vote.action',
        link: { to: '/app/pelada/$sessionId/resenha', params: { sessionId: lastSession.id } },
        tone: 'plain',
      })
    }
    return todos
  }, [
    group,
    viewerId,
    can,
    access,
    next,
    roster,
    unrecorded,
    memberships,
    ledger,
    lastPoll,
    lastSession,
    keeper,
    calls,
    competitions,
    matches,
    intl,
    format,
    monthName,
  ])
}

/**
 * The list itself: a quiet "all done" when it is empty, never a missing
 * section. Its header leads to the caixa, where most of what is owed and paid
 * is settled, for whoever may open it.
 */
export function Todos({
  todos,
  groupId,
  seesLedger,
}: {
  todos: readonly Todo[]
  groupId: GroupId
  /** Guests and outsiders have no caixa to open. */
  seesLedger: boolean
}) {
  const intl = useIntl()
  return (
    <Section
      id={homeSections.todo}
      title={intl.formatMessage({ id: 'home.todo.title' })}
      action={
        seesLedger ? (
          <Link
            to="/app/grupo/$groupId/caixa"
            params={{ groupId }}
            className={headerLinkClass}
            data-testid="home-ledger"
          >
            <FormattedMessage id="home.links.ledger" />
          </Link>
        ) : undefined
      }
    >
      {todos.length === 0 ? (
        <Card className="flex items-center gap-3" data-testid="todo-empty">
          <CheckCircle2 aria-hidden="true" className="size-5 text-positive" />
          <p className="text-sm text-text-muted">
            <FormattedMessage id="home.todo.empty" />
          </p>
        </Card>
      ) : (
        <ul
          className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface"
          data-testid="todos"
        >
          {todos.map((todo) => {
            const Icon = todo.icon
            return (
              <li
                key={todo.id}
                className="flex min-h-14 items-center gap-3 px-3 py-2"
                data-testid={`todo-${todo.id}`}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    'size-5 shrink-0',
                    todo.tone === 'money' ? 'text-warning' : 'text-text-muted',
                  )}
                />
                <p className="min-w-0 flex-1 text-sm font-semibold">{todo.text}</p>
                <Link {...todo.link} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                  <FormattedMessage id={todo.action} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}
