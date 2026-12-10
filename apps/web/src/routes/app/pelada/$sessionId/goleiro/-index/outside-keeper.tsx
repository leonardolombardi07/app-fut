import { type SessionId } from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { type CallSession, useCallSessions, useGroup, useVenues, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { NotFound } from '../../../../-shared/not-found'
import { Screen } from '../../../../-shared/screen'
import { type KeeperCall, useKeeperCalls } from '../../-shared/use-keeper-calls'
import { KeeperJob } from './keeper-view'

/**
 * A keeper from outside the group, who reads none of its rows: the pelada
 * from `callSessions`, the organizers' contact from `keeperJob`, the offer
 * from the shared open calls. Anyone the calls never named finds nothing.
 */
export function OutsideKeeper({ sessionId }: { sessionId: SessionId }) {
  const viewer = useViewer()
  const calls = useKeeperCalls(sessionId)
  const mine = useMemo(
    () => calls.filter((call) => call.applications.some((row) => row.playerId === viewer.playerId)),
    [calls, viewer.playerId],
  )
  const day = useCallSessions(mine).get(sessionId)
  if (day === undefined) return <NotFound />
  return <OutsidePage day={day} calls={mine} />
}

function OutsidePage({ day, calls }: { day: CallSession; calls: readonly KeeperCall[] }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const group = useGroup(day.groupId)
  const venue = useVenues().find((row) => row.id === day.venueId)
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
    </Screen>
  )
}
