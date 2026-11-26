import { displayName, summarize, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Share2, Timer, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  now,
  useGroup,
  useGroupInsights,
  useLedger,
  usePlayers,
  useRoster,
  useSessions,
  useStanding,
  useVenues,
  type GroupInsights,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { PlayerRow } from '../-shared/player-row'
import { ScoreChip, shownScore } from '../-shared/skill/score-chip'
import { Screen, Section } from '../-shared/screen'
import { AnswerPanel, SessionSummary } from '../-shared/session-panel'
import { GroupSwitcher } from './group-switcher'
import { RecapCard } from './recap-card'
import { ScheduleSheet } from '../-shared/schedule-sheet'

const threeHours = 3 * 60 * 60 * 1000

const shortcutClass =
  'flex min-h-20 flex-col items-start justify-between gap-2 rounded-2xl border border-border p-3 text-sm font-semibold'

function NextSession({
  groupId,
  sessionId,
  viewerId,
  insights,
}: {
  insights: GroupInsights
  groupId: GroupId
  sessionId: ReturnType<typeof useSessions>[number]['id']
  viewerId: PlayerId
}) {
  const group = useGroup(groupId)
  const sessions = useSessions(groupId)
  const session = sessions.find((row) => row.id === sessionId)
  const roster = useRoster(sessionId, session?.capacity ?? 0)
  const venues = useVenues()
  if (!group || !session) return null
  return (
    <Card className="flex flex-col gap-4" data-testid="next-session">
      <SessionSummary
        session={session}
        roster={roster}
        venue={venues.find((venue) => venue.id === session.venueId)}
      />
      <AnswerPanel
        session={session}
        group={group}
        roster={roster}
        viewerId={viewerId}
        insights={insights}
      />
      <Link
        to="/app/pelada/$sessionId"
        params={{ sessionId }}
        data-testid="next-session-open"
        className={buttonClass({ variant: 'ghost', size: 'sm' })}
      >
        <FormattedMessage id="common.seeAll" />
      </Link>
    </Card>
  )
}

/** The home of one group, for whoever is looking at it. */
export function GroupHome({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(groupId)
  const sessions = useSessions(groupId)
  const players = usePlayers()
  const insights = useGroupInsights(groupId)
  const ledger = useLedger(groupId)
  const { can } = useStanding(groupId, viewerId)
  const [scheduling, setScheduling] = useState(false)

  const { next, last, unrecorded } = useMemo(() => {
    const cutoff = new Date(new Date(now()).getTime() - threeHours).toISOString()
    const upcoming = sessions
      .filter(
        (session) =>
          (session.status === 'scheduled' || session.status === 'live') &&
          session.startsAt >= cutoff,
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    const finished = sessions
      .filter((session) => session.status === 'finished')
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    /* The latest session that started, was never closed and is not the one happening. */
    const open = sessions
      .filter(
        (session) =>
          (session.status === 'scheduled' || session.status === 'live') &&
          session.startsAt < cutoff,
      )
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    return { next: upcoming[0], last: finished[0], unrecorded: open[0] }
  }, [sessions])

  const top = useMemo(
    () =>
      [...insights.ratings]
        .filter(([, rating]) => !rating.provisional)
        .sort(([, a], [, b]) => b.value - a.value)
        .slice(0, 3)
        .flatMap(([playerId, rating]) => {
          const player = players.get(playerId)
          return player ? [{ player, rating }] : []
        }),
    [insights.ratings, players],
  )

  const viewer = players.get(viewerId)
  const myBalance = insights.balances.get(viewerId) ?? 0
  const summary = useMemo(() => summarize(ledger), [ledger])

  if (!group) return null

  return (
    <Screen
      group={group}
      title={intl.formatMessage(
        { id: 'home.greeting' },
        { name: viewer ? displayName(viewer) : '' },
      )}
      actions={<GroupSwitcher viewerId={viewerId} currentId={groupId} />}
    >
      {/* On a phone one column, where what is owed comes before the last recap. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8">
        <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-6">
          <Section title={intl.formatMessage({ id: 'home.next' })}>
            {next ? (
              <NextSession
                groupId={groupId}
                sessionId={next.id}
                viewerId={viewerId}
                insights={insights}
              />
            ) : (
              <EmptyState
                title={intl.formatMessage({ id: 'home.noSession.title' })}
                description={intl.formatMessage({ id: 'home.noSession.description' })}
                {...(can('session.manage')
                  ? {
                      action: (
                        <Button
                          data-testid="schedule-open"
                          onClick={() => {
                            setScheduling(true)
                          }}
                        >
                          <FormattedMessage id="home.schedule" />
                        </Button>
                      ),
                    }
                  : {})}
              />
            )}
          </Section>

          {can('session.manage') && unrecorded ? (
            <Card className="flex items-center justify-between gap-4" data-testid="unrecorded">
              <div className="min-w-0">
                <p className="font-semibold">
                  <FormattedMessage id="home.unrecorded.title" />
                </p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage
                    id="home.unrecorded.description"
                    values={{ date: format.date(unrecorded.startsAt) }}
                  />
                </p>
              </div>
              <Link
                to="/app/pelada/$sessionId/partidas"
                params={{ sessionId: unrecorded.id }}
                data-testid="unrecorded-open"
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
              >
                <FormattedMessage id="home.unrecorded.action" />
              </Link>
            </Card>
          ) : null}

          {can('session.manage') && next ? (
            <Section title={intl.formatMessage({ id: 'home.organizer.title' })}>
              <div className="grid grid-cols-3 gap-2">
                <Link
                  className={shortcutClass}
                  to="/app/pelada/$sessionId/campo"
                  params={{ sessionId: next.id }}
                  data-testid="shortcut-board"
                >
                  <Timer aria-hidden="true" className="size-6" />
                  <FormattedMessage id="home.organizer.board" />
                </Link>
                <Link
                  className={shortcutClass}
                  to="/app/pelada/$sessionId"
                  params={{ sessionId: next.id }}
                  data-testid="shortcut-share"
                >
                  <Share2 aria-hidden="true" className="size-6" />
                  <FormattedMessage id="home.organizer.share" />
                </Link>
                <Link
                  className={shortcutClass}
                  to="/app/grupo/$groupId/caixa"
                  params={{ groupId }}
                  data-testid="shortcut-charge"
                >
                  <Wallet aria-hidden="true" className="size-6" />
                  <FormattedMessage id="home.organizer.charge" />
                </Link>
              </div>
            </Section>
          ) : null}

          {can('session.manage') && next ? (
            <Button
              variant="ghost"
              size="sm"
              data-testid="schedule-another"
              onClick={() => {
                setScheduling(true)
              }}
            >
              <FormattedMessage id="home.scheduleAnother" />
            </Button>
          ) : null}

          {last ? (
            <div className="order-1 px-1 py-2 lg:order-none">
              <RecapCard session={last} players={players} />
            </div>
          ) : null}
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {can('ledger.view') && summary.outstanding > 0 ? (
            <Card className="flex items-center justify-between gap-4" data-testid="group-owed">
              <div>
                <p className="font-semibold">
                  <FormattedMessage
                    id="home.owed.title"
                    values={{ amount: format.money(summary.outstanding) }}
                  />
                </p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage
                    id="home.owed.description"
                    values={{ count: summary.debtors }}
                  />
                </p>
              </div>
              <Link
                to="/app/grupo/$groupId/caixa"
                params={{ groupId }}
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
              >
                <FormattedMessage id="home.owed.action" />
              </Link>
            </Card>
          ) : null}

          {myBalance > 0 ? (
            <Card className="flex items-center justify-between gap-4" data-testid="my-debt">
              <div>
                <p className="font-semibold">
                  <FormattedMessage
                    id="home.debt.title"
                    values={{ amount: format.money(myBalance) }}
                  />
                </p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage id="home.debt.description" />
                </p>
              </div>
              <Link
                to="/app/grupo/$groupId/caixa"
                params={{ groupId }}
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
              >
                <FormattedMessage id="home.debt.action" />
              </Link>
            </Card>
          ) : null}

          <div className="order-2 lg:order-none">
            <Section
              title={intl.formatMessage({ id: 'home.ranking.title' })}
              action={
                <Link
                  to="/app/grupo/$groupId/ranking"
                  params={{ groupId }}
                  className="text-sm font-semibold underline underline-offset-4"
                >
                  <FormattedMessage id="common.seeAll" />
                </Link>
              }
            >
              <ol className="divide-y divide-border">
                {top.map(({ player, rating }, index) => (
                  <PlayerRow
                    key={player.id}
                    player={player}
                    leading={
                      <span className="w-5 text-center font-display text-xl">{index + 1}</span>
                    }
                    trailing={<ScoreChip value={shownScore(rating)} />}
                  />
                ))}
              </ol>
            </Section>
          </div>
        </div>
      </div>
      <ScheduleSheet group={group} open={scheduling} onOpenChange={setScheduling} />
    </Screen>
  )
}
