import { displayName, summarize, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ClipboardPaste, Share2, Timer, Wallet } from 'lucide-react'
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
import { Screen, Section } from '../-shared/screen'
import { AnswerPanel, SessionSummary } from '../-shared/session-panel'
import { GroupSwitcher } from './group-switcher'
import { RecapCard } from './recap-card'
import { ScheduleSheet } from './schedule-sheet'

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
        to="/app/jogo/$sessionId"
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

  const { next, last } = useMemo(() => {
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
    return { next: upcoming[0], last: finished[0] }
  }, [sessions])

  const top = useMemo(
    () =>
      [...insights.ratings]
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
      kicker={group.name}
      title={intl.formatMessage(
        { id: 'home.greeting' },
        { name: viewer ? displayName(viewer) : '' },
      )}
      actions={<GroupSwitcher viewerId={viewerId} currentId={groupId} />}
    >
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

      {can('session.manage') && next ? (
        <Section title={intl.formatMessage({ id: 'home.organizer.title' })}>
          <div className="grid grid-cols-4 gap-2">
            <Link
              className={shortcutClass}
              to="/app/jogo/$sessionId/quadra"
              params={{ sessionId: next.id }}
              data-testid="shortcut-board"
            >
              <Timer aria-hidden="true" className="size-6" />
              <FormattedMessage id="home.organizer.board" />
            </Link>
            <Link
              className={shortcutClass}
              to="/app/jogo/$sessionId"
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
            <Link
              className={shortcutClass}
              to="/app/grupo/$groupId/importar"
              params={{ groupId }}
              data-testid="shortcut-import"
            >
              <ClipboardPaste aria-hidden="true" className="size-6" />
              <FormattedMessage id="home.organizer.import" />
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
              <FormattedMessage id="home.owed.description" values={{ count: summary.debtors }} />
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
              <FormattedMessage id="home.debt.title" values={{ amount: format.money(myBalance) }} />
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

      {last ? (
        <div className="px-1 py-2">
          <RecapCard session={last} players={players} />
        </div>
      ) : null}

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
              leading={<span className="w-5 text-center font-display text-xl">{index + 1}</span>}
              trailing={
                <span className="font-display text-2xl">{format.rating(rating.value)}</span>
              }
            />
          ))}
        </ol>
      </Section>
      <ScheduleSheet group={group} open={scheduling} onOpenChange={setScheduling} />
    </Screen>
  )
}
