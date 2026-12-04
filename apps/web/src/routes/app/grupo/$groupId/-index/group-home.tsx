import {
  displayName,
  ledgerAccess,
  lineOf,
  rosterOf,
  type Group,
  type Match,
  type GroupId,
  type PlayerId,
} from '@repo/domain'
import { Link, useRouter } from '@tanstack/react-router'
import { CalendarPlus, Share2, Timer, Trophy, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useIdlePrefetch } from '@/lib/prefetch'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  useGroup,
  useGroupCompetitions,
  useGroupInsights,
  useLedger,
  useMemberships,
  usePlayers,
  usePollsOfSessions,
  useAttendancesOfSessions,
  useRoster,
  useStanding,
  useVenues,
  type GroupInsights,
} from '@/lib/data'
import { PlayerRow } from '../../../-shared/player-row'
import { Screen, Section } from '../../../-shared/screen'
import { AnswerPanel, SessionSummary } from '../../../-shared/session-panel'
import { ScoreChip, shownScore } from '../../../-shared/skill/score-chip'
import {
  byPhase,
  keyOf,
  recentCount,
  useFacts,
  useRecent,
  type Facts,
  type RecentItem,
  type RecentSession,
} from '../../../-shared/recent/recent'
import { topRated } from '../../../-shared/top-rated/top-rated'
import { FactLinks, phaseValues } from '../../../-shared/recent/recent-row'
import { RecentSkeleton } from '../../../-shared/recent/recent-skeleton'
import { homeSections } from '../../../-shared/home-sections'
import { lazySheet } from '@/components/ui/sheet'
import { Recent } from './recent'
import { DebtBanner } from './debt-banner'
import { Explore } from './explore'
import { KeeperCard } from '../../../-shared/keeper-card'
import { MyNumbers } from './my-numbers'
import { RatingMoves } from './rating-moves'
import { RecapCard } from './recap-card'
import { Todos, useTodos } from './todo'

/* What the home creates is a drawer each, loaded as its button is neared, not with the home. */
const sheets = {
  session: lazySheet(() =>
    import('../../../-shared/schedule-sheet').then((module) => module.ScheduleSheet),
  ),
  person: lazySheet(() =>
    import('../../../-shared/add-person-sheet').then((module) => module.AddPersonSheet),
  ),
  championship: lazySheet(() =>
    import('../../../campeonatos/-shared/new-championship-sheet').then(
      (module) => module.NewChampionshipSheet,
    ),
  ),
}

const noMatches: readonly Match[] = []

const shortcutClass =
  'flex min-h-20 flex-col items-start justify-between gap-2 rounded-2xl border border-border p-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/** The next pelada, with the answer right there: the first thing anyone comes to do. */
function NextSession({
  item,
  facts,
  viewerId,
  insights,
  manages,
}: {
  item: RecentSession
  facts: Facts | undefined
  viewerId: PlayerId
  insights: GroupInsights
  manages: boolean
}) {
  const { session } = item
  const group = useGroup(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  const venues = useVenues()
  if (!group) return null
  return (
    <Card className="flex flex-col gap-4" data-testid="next-session">
      <Badge tone={item.phase === 'ongoing' ? 'positive' : 'neutral'} className="self-start">
        <FormattedMessage id="recent.phase" values={phaseValues(item)} />
      </Badge>
      <div className="-mt-2">
        <SessionSummary
          session={session}
          roster={roster}
          venue={venues.find((venue) => venue.id === session.venueId)}
        />
      </div>
      <AnswerPanel
        session={session}
        group={group}
        roster={roster}
        viewerId={viewerId}
        insights={insights}
      />
      {/* The organizer's day starts here: the board, and the link for the group chat. */}
      {manages ? (
        <div className="grid grid-cols-2 gap-2">
          <Link
            className={shortcutClass}
            to="/app/pelada/$sessionId/campo"
            params={{ sessionId: session.id }}
            data-testid="shortcut-board"
          >
            <Timer aria-hidden="true" className="size-6" />
            <FormattedMessage id="home.organizer.board" />
          </Link>
          <Link
            className={shortcutClass}
            to="/app/pelada/$sessionId"
            params={{ sessionId: session.id }}
            data-testid="shortcut-share"
          >
            <Share2 aria-hidden="true" className="size-6" />
            <FormattedMessage id="home.organizer.share" />
          </Link>
        </div>
      ) : null}
      {/* Its venue and its list are above; the facts lead on to the players, matches and goals. */}
      <FactLinks item={item} facts={facts} venue={false} className="-mt-2" />
    </Card>
  )
}

/** In the lead's place when nothing is coming: says so, and lets an organizer fix it. */
function NoneScheduled({ manages, onSchedule }: { manages: boolean; onSchedule: () => void }) {
  return (
    <Card className="flex flex-col gap-3" data-testid="next-session-none">
      <div>
        <p className="font-semibold">
          <FormattedMessage id="home.noSession.title" />
        </p>
        <p className="text-sm text-text-muted">
          <FormattedMessage id={manages ? 'home.noSession.description' : 'home.noSession.player'} />
        </p>
      </div>
      {manages ? (
        <Button
          className="self-start"
          data-testid="schedule-open"
          {...sheets.session.intent}
          onClick={onSchedule}
        >
          <FormattedMessage id="home.schedule" />
        </Button>
      ) : null}
    </Card>
  )
}

/**
 * The home of one group, for whoever is looking at it. It answers two things
 * in order: what needs me now (the next pelada and my answer, then a list of
 * what is waiting on me, which is an organizer's desk and a player's short
 * reminder), and what is going on (my numbers, the championships, the last
 * recap, the ranking). It ends with every area of the group, each with a line
 * on what is there, so nothing is hidden behind the navigation. The week
 * across groups is on the person's own screen (`/app/voce`), not here. Phones read it as one column in that order; wide screens
 * put the person's own corner beside the main column.
 */
export function GroupHome({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const group = useGroup(groupId)
  if (!group) return null
  return <Home group={group} viewerId={viewerId} />
}

function Home({ group, viewerId }: { group: Group; viewerId: PlayerId }) {
  const intl = useIntl()
  const groupId = group.id
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  /* Computed once here and passed down. */
  const insights = useGroupInsights(groupId)
  const ledger = useLedger(groupId)
  const competitions = useGroupCompetitions(groupId)
  const source = useRecent(groupId)
  const { can, standing } = useStanding(groupId, viewerId)
  const access = ledgerAccess(standing, group.ledger)
  const [creating, setCreating] = useState<'session' | 'person' | 'championship'>()

  /*
   * One order for the whole block: what is on, what comes next, what was
   * played. The same rule picks the pelada the home leads with, the last one
   * played and the one never recorded, so the block and the to-do list agree.
   */
  const { lead, next, last, unrecorded, recent } = useMemo(() => {
    if (source.status === 'loading') {
      return {
        lead: undefined,
        next: undefined,
        last: undefined,
        unrecorded: undefined,
        recent: [],
      }
    }
    const { ordered } = source
    const lead = ordered.find((item) => item.phase !== 'history')
    return {
      lead,
      next: lead?.session,
      last: ordered.find((item) => item.session.status === 'finished')?.session,
      unrecorded: ordered.find(
        (item) => item.phase === 'history' && item.session.status !== 'finished',
      )?.session,
      /* The lead pelada has its own card; the rest share one list. */
      recent: [...source.sessions, ...source.competitions]
        .sort(byPhase)
        .filter((item) => item !== lead),
    }
  }, [source])
  const shown = useMemo(
    (): readonly RecentItem[] => (lead === undefined ? recent : [lead, ...recent]),
    [lead, recent],
  )
  const facts = useFacts(shown, source.status === 'ready' ? source.matches : noMatches)

  /* The pelada the home leads with is the likeliest press: its screen is fetched once this one is drawn. */
  const router = useRouter()
  useIdlePrefetch(next?.id ?? '', () =>
    next === undefined
      ? []
      : [
          () =>
            router.preloadRoute({ to: '/app/pelada/$sessionId', params: { sessionId: next.id } }),
        ],
  )
  const nextIds = useMemo(() => (next ? [next.id] : []), [next])
  const nextAnswers = useAttendancesOfSessions(nextIds)
  const nextRoster = useMemo(
    () => (next ? rosterOf(next.capacity, nextAnswers) : undefined),
    [next, nextAnswers],
  )
  const lastIds = useMemo(() => (last ? [last.id] : []), [last])
  const lastPoll = usePollsOfSessions(lastIds).find((poll) => poll.kind === 'bestPlayer')
  const lastAnswers = useAttendancesOfSessions(lastIds)
  /* Organizers rank any day; players only one they were at. */
  const ranksLast =
    can('session.manage') ||
    lastAnswers.some(
      (row) => row.playerId === viewerId && row.answer === 'in' && row.present !== false,
    )

  const top = useMemo(() => topRated(insights.ratings, players), [insights.ratings, players])

  const viewer = players.get(viewerId)
  /* Positive: the person owes the group. */
  const owed = insights.balances.get(viewerId)
  const manages = can('session.manage')
  const isKeeper = viewer !== undefined && lineOf(viewer.position) === 'goalkeeper'
  const pastChampionships = useMemo(
    () => [...competitions].sort((a, b) => b.id.localeCompare(a.id)),
    [competitions],
  )
  const todos = useTodos({
    group,
    viewerId,
    can,
    access,
    next,
    roster: nextRoster,
    unrecorded,
    memberships,
    ledger,
    lastPoll: ranksLast ? lastPoll : undefined,
    lastSession: last,
    keeper: isKeeper,
  })

  const creates = [
    ...(manages
      ? [{ id: 'session' as const, icon: CalendarPlus, label: 'home.schedule' as const }]
      : []),
    ...(can('roster.edit')
      ? [{ id: 'person' as const, icon: UserPlus, label: 'home.create.person' as const }]
      : []),
    ...(can('competition.manage')
      ? [{ id: 'championship' as const, icon: Trophy, label: 'home.create.championship' as const }]
      : []),
  ]

  return (
    <Screen
      group={group}
      title={intl.formatMessage(
        { id: 'home.greeting' },
        { name: viewer ? displayName(viewer) : '' },
      )}
    >
      <div className="@container flex flex-col gap-6">
        {/* What an organizer starts most, one tap away; scrolls sideways on a phone. */}
        {creates.length === 0 ? null : (
          <div
            className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
            data-testid="home-create"
          >
            {creates.map((create) => {
              const Icon = create.icon
              return (
                <Button
                  key={create.id}
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  data-testid={`home-create-${create.id}`}
                  {...sheets[create.id].intent}
                  onClick={() => {
                    setCreating(create.id)
                  }}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  <FormattedMessage id={create.label} />
                </Button>
              )
            })}
          </div>
        )}

        {/* On a phone one column in priority order; from desktop, the person's corner sits beside. */}
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8">
          <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-6">
            {owed !== undefined && owed > 0 ? (
              <div className="order-first lg:order-none">
                <DebtBanner groupId={groupId} owed={owed} />
              </div>
            ) : null}
            <div className="order-1 lg:order-none">
              <Section
                id={homeSections.recent}
                title={intl.formatMessage({ id: 'home.recent.title' })}
              >
                {source.status === 'loading' ? (
                  <Card className="p-0">
                    <RecentSkeleton count={recentCount} />
                  </Card>
                ) : lead === undefined && recent.length === 0 ? (
                  <EmptyState
                    title={intl.formatMessage({ id: 'home.noSession.title' })}
                    description={intl.formatMessage({ id: 'home.noSession.description' })}
                    {...(manages
                      ? {
                          action: (
                            <Button
                              data-testid="schedule-open"
                              {...sheets.session.intent}
                              onClick={() => {
                                setCreating('session')
                              }}
                            >
                              <FormattedMessage id="home.schedule" />
                            </Button>
                          ),
                        }
                      : {})}
                  />
                ) : (
                  <Recent groupId={groupId} items={recent} facts={facts}>
                    {lead === undefined ? (
                      <NoneScheduled
                        manages={manages}
                        onSchedule={() => {
                          setCreating('session')
                        }}
                      />
                    ) : (
                      <NextSession
                        item={lead}
                        facts={facts.get(keyOf(lead))}
                        viewerId={viewerId}
                        insights={insights}
                        manages={manages}
                      />
                    )}
                  </Recent>
                )}
              </Section>
            </div>
            <div className="order-2 lg:order-none">
              <Todos todos={todos} />
            </div>
            <div className="order-9 lg:order-none">
              <Explore groupId={groupId} seesLedger={access.sees !== 'none'} keeper={isKeeper} />
            </div>
          </div>
          <div className="contents lg:flex lg:flex-col lg:gap-6">
            {isKeeper ? (
              <div className="order-3 empty:hidden lg:order-none">
                <KeeperCard playerId={viewerId} />
              </div>
            ) : null}
            <div className="order-3 lg:order-none">
              <MyNumbers groupId={groupId} viewerId={viewerId} insights={insights} />
            </div>
            {last ? (
              <div className="order-6 lg:order-none">
                <RecapCard session={last} players={players} />
              </div>
            ) : null}
            {top.length === 0 ? null : (
              <div className="order-7 lg:order-none">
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
            )}
            <div className="order-8 empty:hidden lg:order-none">
              <RatingMoves groupId={groupId} insights={insights} />
            </div>
          </div>
        </div>
      </div>
      <sheets.session.Sheet
        group={group}
        open={creating === 'session'}
        onOpenChange={(open) => {
          setCreating(open ? 'session' : undefined)
        }}
      />
      <sheets.person.Sheet
        groupId={groupId}
        open={creating === 'person'}
        onOpenChange={(open) => {
          setCreating(open ? 'person' : undefined)
        }}
      />
      <sheets.championship.Sheet
        group={group}
        past={pastChampionships}
        open={creating === 'championship'}
        onOpenChange={(open) => {
          setCreating(open ? 'championship' : undefined)
        }}
      />
    </Screen>
  )
}
