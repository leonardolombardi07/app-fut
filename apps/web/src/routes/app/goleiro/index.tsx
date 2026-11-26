import { isPlayerCall, type GroupId, type PlayerId } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  now,
  useAllSessions,
  useAttendancesOfSessions,
  useGroupInsights,
  useGroups,
  useHomeGroupId,
  useOpenCalls,
  usePlayer,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { NotFound } from '../-shared/not-found'
import { Screen, Section } from '../-shared/screen'
import { shownScore } from '../-shared/skill/score-chip'
import { sessionWhen } from '../-shared/session-panel'

export const Route = createFileRoute('/app/goleiro/')({
  component: KeeperScreen,
})

/* Goalkeepers are often hired: their own bookings, reputation and payout, across groups. */
function KeeperScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId)
  const groupId = useHomeGroupId(viewer.playerId)
  if (!player) return <NotFound />
  if (player.position !== 'goalkeeper' || groupId === undefined) {
    return (
      <Screen title={intl.formatMessage({ id: 'keeper.title' })} back={{ to: '/app/mais' }}>
        <EmptyState title={intl.formatMessage({ id: 'keeper.notKeeper' })} />
      </Screen>
    )
  }
  return <Keeper playerId={viewer.playerId} groupId={groupId} />
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border p-3 text-center">
      <p className="font-display text-4xl leading-none">{value}</p>
      <p className="mt-1 text-xs font-semibold tracking-wide text-text-muted uppercase">{label}</p>
    </div>
  )
}

function Keeper({ playerId, groupId }: { playerId: PlayerId; groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const insights = useGroupInsights(groupId)
  const sessions = useAllSessions()
  const groups = useGroups()
  const calls = useOpenCalls()

  const upcoming = useMemo(
    () =>
      sessions
        .filter((session) => session.status === 'scheduled' && session.startsAt > now())
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [sessions],
  )
  const upcomingIds = useMemo(() => upcoming.map((session) => session.id), [upcoming])
  const attendances = useAttendancesOfSessions(upcomingIds)
  const booked = upcoming.filter((session) =>
    attendances.some(
      (attendance) =>
        attendance.sessionId === session.id &&
        attendance.playerId === playerId &&
        attendance.answer === 'in',
    ),
  )
  const keeperCalls = calls.filter(
    (call) => isPlayerCall(call) && call.role === 'goalkeeper' && call.status === 'open',
  )
  const rating = insights.ratings.get(playerId)
  const reliability = insights.reliability.get(playerId)
  const record = insights.records.get(playerId)

  return (
    <Screen
      title={intl.formatMessage({ id: 'keeper.title' })}
      back={{ to: '/app/mais' }}
      className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10"
    >
      <Section title={intl.formatMessage({ id: 'keeper.reputation' })}>
        <div className="grid grid-cols-3 gap-2" data-testid="keeper-reputation">
          <Tile
            label={intl.formatMessage({ id: 'keeper.rating' })}
            value={format.score(shownScore(rating))}
          />
          <Tile
            label={intl.formatMessage({ id: 'keeper.reliability' })}
            value={reliability === undefined ? '-' : format.percent(reliability)}
          />
          <Tile
            label={intl.formatMessage({ id: 'keeper.games' })}
            value={String(record?.games ?? 0)}
          />
        </div>
      </Section>

      <Section title={intl.formatMessage({ id: 'keeper.bookings' })}>
        {booked.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'keeper.bookings.empty' })} />
        ) : (
          <ul className="flex flex-col gap-2" data-testid="keeper-bookings">
            {booked.map((session) => (
              <li key={session.id}>
                <Link
                  to="/app/pelada/$sessionId"
                  params={{ sessionId: session.id }}
                  className="block rounded-2xl border border-border p-4"
                >
                  <span className="block font-semibold first-letter:uppercase">
                    {sessionWhen(intl, format, session)}
                  </span>
                  <span className="block text-sm text-text-muted">
                    {groups.find((group) => group.id === session.groupId)?.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={intl.formatMessage({ id: 'keeper.calls' })}>
        {keeperCalls.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="keeper.calls.empty" />
          </p>
        ) : (
          <Link
            to="/app/descobrir"
            search={{ papel: 'goleiro' }}
            className={buttonClass({ variant: 'secondary' })}
          >
            <FormattedMessage id="keeper.calls.open" />
          </Link>
        )}
      </Section>

      {/* Money: base register. Each payee is paid into an account of their own. */}
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">
          <FormattedMessage id="keeper.payout.title" />
        </p>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="keeper.payout.description" />
        </p>
        <p className="text-sm font-semibold">
          <FormattedMessage id="keeper.payout.pending" />
        </p>
      </Card>
    </Screen>
  )
}
