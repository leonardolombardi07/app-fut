import { effectiveEntries, type CallRole, type InviteId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import {
  ClipboardList,
  Hand,
  Hash,
  ListPlus,
  Megaphone,
  Receipt,
  UserPlus,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { finishSession, useDayLedger, useNow, useGroupOpenCalls, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { cn } from '@/lib/cn'
import { bookingsShown } from '@/lib/unfinished'
import { OpenCallSheet } from '../../../-shared/hiring/open-call-sheet'
import { type Recording } from '../-shared/recording/use-recording'
import { NewMatchWay } from '../-shared/recording/ways'
import { useKeeperCalls } from '../-shared/use-keeper-calls'
import { type SessionDay } from '../-shared/use-session-day'
import { QuickExpense } from './quick-expense'
import { CourtBooking } from './court-booking'
import { ReinstateDay, ReopenDay } from '../-shared/day-way-back'
import { SetupSteps, isSetUp } from './setup-steps'

const tileClass = cn(
  'flex min-h-14 min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-left text-sm font-semibold break-words',
  'hover:bg-surface-muted disabled:cursor-default disabled:opacity-50 disabled:hover:bg-surface',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
)
const iconClass = 'size-5 shrink-0 text-text-muted'

/** Whether anything below would show, so the screen can leave the card out of its layout. */
export function hasQuickActions({ session, can }: SessionDay, money: boolean): boolean {
  /* A called-off day keeps only the way back. */
  if (session.status === 'cancelled') return can('session.manage')
  if (session.status === 'finished') return can('board.operate') || money
  return can('session.manage') || can('board.operate') || money
}

/** Each action keeps the permission of the place it comes from. */
export function QuickActions({
  day,
  recording,
  money,
  inviteId,
  onAddGuest,
  onOpenList,
}: {
  day: SessionDay
  recording: Recording
  money: boolean
  /** The session's invite, when one was made, to see it as a guest would. */
  inviteId: InviteId | undefined
  onAddGuest: () => void
  onOpenList: () => void
}) {
  const { session, can, play } = day
  const intl = useIntl()
  const at = useNow()
  const [calling, setCalling] = useState<CallRole>()
  const [spending, setSpending] = useState(false)
  const calls = useGroupOpenCalls(session.groupId)
  const format = useFormat()
  const viewer = useViewer().playerId
  const ledger = useDayLedger(session.groupId, session.id, viewer)
  /* Finishing records the court price among those present: said before the tap, since it moves money. */
  const courtOnFinish =
    money &&
    session.courtCost > 0 &&
    !effectiveEntries(ledger).some(
      (entry) =>
        entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
    )
  const keeperCalls = useKeeperCalls(session)
  /* A keeper offer already out, or a keeper booked: the tile leads to who answered instead. */
  const keeperAsked = keeperCalls.some(
    (call) =>
      call.status !== 'closed' || call.applications.some((row) => row.status === 'accepted'),
  )
  /* An outfield call already open for the day: the tile follows it instead of asking twice. */
  const called = calls.find(
    (call) =>
      call.kind === 'session' &&
      call.sessionId === session.id &&
      call.role === 'outfield' &&
      call.status === 'open',
  )
  if (!hasQuickActions(day, money)) return null
  const sessionId = session.id
  if (session.status === 'cancelled') {
    return (
      <Card className="flex flex-col gap-3" data-testid="quick-actions">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="session.quick.title" />
        </h2>
        <ReinstateDay sessionId={sessionId} />
      </Card>
    )
  }
  const manages = can('session.manage')
  const records = can('board.operate')
  const open = session.status !== 'finished'
  /* A day that has started may be written up and closed without ever opening the board. */
  const started = session.status !== 'scheduled' || session.startsAt <= at
  const playing = play.matches.some((match) => match.status === 'live')
  /* Asking the network is for a day still ahead: the server refuses a call for one that started. */
  const hires = can('call.manage') && session.status === 'scheduled'
  /*
   * A pelada just made has nobody and no teams: the next steps lead instead of
   * the day's board, which has nothing to run until both are there.
   */
  const settingUp = manages && session.status === 'scheduled' && !started && !isSetUp(day)

  return (
    /* Sized by its own box: in a narrow column of the overview the tiles stack instead of crushing their labels. */
    <Card className="@container flex flex-col gap-3" data-testid="quick-actions">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id={settingUp ? 'session.setup.title' : 'session.quick.title'} />
        </h2>
        {settingUp ? (
          <FieldHelp
            label={intl.formatMessage({ id: 'session.setup.title' })}
            help={intl.formatMessage({ id: 'session.setup.help' })}
          />
        ) : null}
        {/* What the recording tiles take is an explanation, not something to read every time. */}
        {records && started ? (
          <FieldHelp
            label={intl.formatMessage({ id: 'session.quick.title' })}
            help={intl.formatMessage({ id: 'session.quick.record' })}
          />
        ) : null}
      </div>
      {settingUp ? <SetupSteps day={day} onOpenList={onOpenList} /> : null}
      {manages && open && !settingUp ? (
        <Link
          to="/app/pelada/$sessionId/ao-vivo"
          params={{ sessionId }}
          data-testid="open-board"
          className={buttonClass({ fullWidth: true, size: 'court' })}
        >
          <FormattedMessage id="session.manage.board" />
        </Link>
      ) : null}
      {/* Under the board's button it is outlined, so the card never holds two filled buttons. */}
      {records && started ? (
        <NewMatchWay onClick={recording.match} quiet={manages && open && !settingUp} />
      ) : null}
      <div className="grid grid-cols-1 gap-2 @2xs:grid-cols-2">
        {records && started ? (
          <>
            <button
              type="button"
              className={tileClass}
              data-testid="quick-tally"
              onClick={recording.tally}
            >
              <Hash aria-hidden="true" className={iconClass} />
              <FormattedMessage id="session.quick.tally" />
            </button>
            <button
              type="button"
              className={tileClass}
              data-testid="quick-result"
              onClick={recording.result}
            >
              <ClipboardList aria-hidden="true" className={iconClass} />
              <FormattedMessage id="session.quick.result" />
            </button>
            {recording.event ? (
              <button
                type="button"
                className={tileClass}
                data-testid="quick-event"
                onClick={recording.event}
              >
                <ListPlus aria-hidden="true" className={iconClass} />
                <FormattedMessage id="session.quick.event" />
              </button>
            ) : null}
          </>
        ) : null}
        {manages && open && !settingUp ? (
          <>
            <button
              type="button"
              className={tileClass}
              data-testid="add-guest"
              onClick={onAddGuest}
            >
              <UserPlus aria-hidden="true" className={iconClass} />
              <FormattedMessage id="session.manage.addGuest" />
            </button>
          </>
        ) : null}
        {hires ? (
          <>
            {keeperAsked ? (
              <Link
                to="/app/pelada/$sessionId/goleiro"
                params={{ sessionId }}
                className={tileClass}
                data-testid="quick-hire-keeper"
              >
                <Hand aria-hidden="true" className={iconClass} />
                <FormattedMessage id="hire.card.review" />
              </Link>
            ) : (
              <button
                type="button"
                aria-haspopup="dialog"
                className={tileClass}
                data-testid="quick-hire-keeper"
                onClick={() => {
                  setCalling('goalkeeper')
                }}
              >
                <Hand aria-hidden="true" className={iconClass} />
                <FormattedMessage id="hire.card.hire" />
              </button>
            )}
            {called ? (
              <Link
                to="/app/descobrir"
                search={{ aba: 'reforcos' }}
                className={tileClass}
                data-testid="quick-called"
              >
                <Megaphone aria-hidden="true" className={iconClass} />
                <FormattedMessage
                  id="session.manage.called"
                  values={{
                    count: called.applications.filter((row) => row.status === 'pending').length,
                  }}
                />
              </Link>
            ) : (
              <button
                type="button"
                aria-haspopup="dialog"
                className={tileClass}
                data-testid="quick-call"
                onClick={() => {
                  setCalling('outfield')
                }}
              >
                <Megaphone aria-hidden="true" className={iconClass} />
                <FormattedMessage id="session.manage.call" />
              </button>
            )}
          </>
        ) : null}
        {records && open && !settingUp ? (
          <Link
            to="/app/pelada/$sessionId/times"
            params={{ sessionId }}
            className={tileClass}
            data-testid="quick-teams"
          >
            <Users aria-hidden="true" className={iconClass} />
            <FormattedMessage id="session.quick.teams" />
          </Link>
        ) : null}
        {money ? (
          <button
            type="button"
            aria-haspopup="dialog"
            className={tileClass}
            data-testid="quick-expense"
            onClick={() => {
              setSpending(true)
            }}
          >
            <Receipt aria-hidden="true" className={iconClass} />
            <FormattedMessage id="session.quick.expense" />
          </button>
        ) : null}
      </div>
      {/* Closing the day tells people: apart from the shortcuts, like editing and calling off. */}
      {manages && open && started ? (
        <div className="flex flex-col gap-1">
          <Button
            variant="secondary"
            fullWidth
            disabled={playing}
            data-testid="session-finish"
            onClick={() => {
              void finishSession({ sessionId })
            }}
          >
            <FormattedMessage id="session.howWasIt.finish" />
          </Button>
          {playing ? (
            <p className="text-center text-sm text-text-muted">
              <FormattedMessage id="session.quick.playing" />
            </p>
          ) : courtOnFinish ? (
            <p className="text-center text-sm text-text-muted" data-testid="finish-court-note">
              <FormattedMessage
                id="session.quick.courtOnFinish"
                values={{ amount: format.money(session.courtCost) }}
              />
            </p>
          ) : null}
        </div>
      ) : null}
      {records && !open ? <ReopenDay sessionId={sessionId} /> : null}
      {/* Changing the day and calling it off are in its settings, from the header. */}
      {/* Booking the court is the bookings area's, hidden with it. */}
      {bookingsShown && manages && session.status === 'scheduled' ? (
        <CourtBooking session={session} />
      ) : null}
      {manages && open && inviteId !== undefined ? (
        <Link
          to="/i/$inviteId"
          params={{ inviteId }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="session.share.preview" />
        </Link>
      ) : null}
      {calling === undefined ? null : (
        <OpenCallSheet
          groupId={session.groupId}
          now={at}
          preset={{ kind: 'session', sessionId, role: calling }}
          onClose={() => {
            setCalling(undefined)
          }}
        />
      )}
      {spending ? (
        <QuickExpense
          session={session}
          onClose={() => {
            setSpending(false)
          }}
        />
      ) : null}
    </Card>
  )
}
