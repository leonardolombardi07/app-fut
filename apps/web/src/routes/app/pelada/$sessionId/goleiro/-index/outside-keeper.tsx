import { takesPrice, type Session, type SessionId } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import {
  type CallGroup,
  type CallSession,
  useCallSessions,
  useMyCalls,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { SessionHub } from '../../-shared/session-hub'
import { type KeeperCall } from '../../-shared/use-keeper-calls'
import { KeeperJob } from './keeper-view'

/**
 * A keeper from outside the group, who reads none of its rows: their own
 * offers for this pelada and the group's name from `myCalls`, the pelada from
 * `callSessions`, the organizers' contact from `keeperJob`. Anyone the calls
 * never named finds nothing. When the group opens the day to them, `session`
 * is the day they read, and the job sits inside its tabs.
 */
export function OutsideKeeper({ sessionId, session }: { sessionId: SessionId; session?: Session }) {
  const { calls, groups } = useMyCalls()
  /* Newest first, closed ones last, as the group's own page lists them. */
  const mine = useMemo(
    () =>
      calls
        .flatMap((call) =>
          call.kind === 'session' &&
          call.sessionId === sessionId &&
          takesPrice(call) &&
          call.applications.length > 0
            ? [call]
            : [],
        )
        .sort(
          (a, b) =>
            Number(a.status === 'closed') - Number(b.status === 'closed') ||
            b.openedAt.localeCompare(a.openedAt),
        ),
    [calls, sessionId],
  )
  const day = useCallSessions(mine).get(sessionId)
  if (day === undefined) return <NotFound />
  const job = <Job day={day} calls={mine} />
  if (session !== undefined) {
    return (
      <SessionHub session={session} tab={null}>
        {job}
      </SessionHub>
    )
  }
  return (
    <OutsidePage day={day} group={groups.get(day.groupId)}>
      {job}
    </OutsidePage>
  )
}

function Job({ day, calls }: { day: CallSession; calls: readonly KeeperCall[] }) {
  const intl = useIntl()
  const viewer = useViewer()
  return (
    <>
      <h2 className="font-display text-3xl uppercase" data-testid="keeper-page-title">
        <FormattedMessage id="hire.page.title" />
      </h2>
      <KeeperJob
        calls={calls}
        viewerId={viewer.playerId}
        playersPerTeam={day.playersPerTeam}
        record={{ groupDays: day.groupDays, groupHired: day.groupHired }}
        booked={<EmptyState title={intl.formatMessage({ id: 'hire.booked.groupOnly' })} />}
      />
    </>
  )
}

function OutsidePage({
  day,
  group,
  children,
}: {
  day: CallSession
  group: CallGroup | undefined
  children: ReactNode
}) {
  const format = useFormat()
  /* Named by the served day: an outside keeper holds neither the day nor its group's core. */
  const venue = day.venue
  return (
    /* The pelada's areas are its group's: the way back is the keeper's own agenda. */
    <Screen title={format.date(day.startsAt)} group={group} back={{ to: '/app/goleiro' }}>
      <p
        className="flex min-h-5 min-w-0 items-center text-xs text-text-muted"
        data-testid="hub-facts"
      >
        {day.status === 'scheduled' ? null : (
          <Badge
            tone={
              day.status === 'live'
                ? 'positive'
                : day.status === 'cancelled'
                  ? 'warning'
                  : 'neutral'
            }
            className="mr-2 shrink-0"
          >
            <span data-testid="hub-status">
              <FormattedMessage id={`session.status.${day.status}`} />
            </span>
          </Badge>
        )}
        <span className="shrink-0">
          <FormattedMessage id="hub.at" values={{ time: format.time(day.startsAt) }} />
        </span>
        {venue === undefined ? null : (
          <>
            <span className="whitespace-pre">{dot}</span>
            <span className="truncate">{venue.name}</span>
          </>
        )}
      </p>
      {children}
    </Screen>
  )
}
