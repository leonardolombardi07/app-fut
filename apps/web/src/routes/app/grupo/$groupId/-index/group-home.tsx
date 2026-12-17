import {
  Centavos,
  displayName,
  ledgerAccess,
  lineOf,
  rosterOf,
  type Group,
  type Competition,
  type GroupId,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { Link, useRouter } from '@tanstack/react-router'
import { Share2, Timer } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useIdlePrefetch } from '@/lib/prefetch'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import {
  coreSubject,
  useAttendancesOfSessions,
  useGroup,
  useGroupForm,
  useGroupMoneyUnwaited,
  useMemberships,
  usePlayers,
  usePollsOfSessions,
  useRoster,
  useStanding,
  useToday,
  useGroupVenues,
} from '@/lib/data'
import { PlayerRow } from '../../../-shared/player-row'
import { Screen, Section } from '../../../-shared/screen'
import { AnswerPanel, SessionSummary } from '../../../-shared/session-panel'
import { ScoreChip, shownScore } from '../../../-shared/skill/score-chip'
import {
  keyOf,
  useFacts,
  useRecent,
  type Facts,
  type RecentSession,
} from '../../../-shared/recent/recent'
import { homeSections } from '../../../-shared/home-sections'
import { useMyGroups } from '../../../-shared/my-groups'
import { topRated } from '../../../-shared/top-rated/top-rated'
import { FactLinks, phaseValues } from '../../../-shared/recent/recent-row'
import { QuickActionsStrip, useQuickActions } from '../../../-shared/quick-actions/quick-actions'
import { Competitions, Sessions } from './recent'
import { HeaderLinks, headerLinkClass } from './header-links'
import { DebtBanner } from './debt-banner'
import { NoOrganizer } from './no-organizer'
import { EmptyBlock } from './empty-block'
import { KeeperCard } from '../../../-shared/keeper-card'
import { MyNumbers } from './my-numbers'
import { RatingMoves } from './rating-moves'
import { RecapCard } from './recap-card'
import { Todos, useTodos } from './todo'
import { useWholeMoneyInput } from '../../../-shared/whole-money'
import { Block } from '@/components/ui/skeleton'
import { deckOf } from '../-shared/abilities/deck'
import { AffinitySection } from './affinity-section'
import { PlacesSection, PlayersSection } from './destinations'
import { pairFirst, type PairFirst } from './pair-order'
import { useAskHomeAhead } from './ask-ahead'

/* The group's stories need its pairs and rivalries, the costly part of the statistics: their own chunk. */
function loadPulse() {
  return import('./pulse-section').then((module) => ({ default: module.PulseSection }))
}
const PulseSection = lazy(loadPulse)

/* Today's ability card: the deck's card and its 3D turn are the home's least urgent code. */
function loadAbilities() {
  return import('./abilities-teaser').then((module) => ({ default: module.AbilitiesTeaser }))
}
const AbilitiesTeaser = lazy(loadAbilities)

/** True once the browser has a quiet moment after the home is drawn. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    /* Safari has no idle callback: a pause after the screen is drawn stands in for it. */
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(() => {
        setIdle(true)
      }, 300)
      return function cancel() {
        clearTimeout(timer)
      }
    }
    const handle = requestIdleCallback(
      () => {
        setIdle(true)
      },
      { timeout: 1500 },
    )
    return function cancel() {
      cancelIdleCallback(handle)
    }
  }, [])
  return idle
}

/** Holds the stories' place while they load, so the areas below do not jump. */
const pulseSkeleton = <Block className="h-56" />

const abilitiesSkeleton = <Block className="h-80" />

/* Title, the card of four figures and the retrospective's card. */
const myNumbersSkeleton = (
  <div className="flex flex-col gap-2">
    <Block className="h-44" />
    <Block className="h-32" />
  </div>
)
const recapSkeleton = <Block className="h-64" />

const recentSkeleton = (
  <div className="@container/pair">
    <div className="grid grid-cols-1 gap-6 @3xl/pair:grid-cols-2">
      <Block className="h-72" />
      <Block className="h-24 @3xl/pair:h-72" />
    </div>
  </div>
)

const shortcutClass =
  'flex min-h-20 flex-col items-start justify-between gap-2 rounded-2xl border border-border p-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

function NextSession({
  item,
  facts,
  viewerId,
  manages,
}: {
  item: RecentSession
  facts: Facts | undefined
  viewerId: PlayerId
  manages: boolean
}) {
  const { session } = item
  const group = useGroup(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  const venues = useGroupVenues(session.groupId)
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
      <AnswerPanel session={session} group={group} roster={roster} viewerId={viewerId} />
      {manages ? (
        <div className="grid grid-cols-2 gap-2">
          <Link
            className={shortcutClass}
            to="/app/pelada/$sessionId/ao-vivo"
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
      {/* Its venue is above. */}
      <FactLinks item={item} facts={facts} venue={false} className="-mt-2" />
    </Card>
  )
}

/**
 * Every group gets the same blocks in the same order (but for the pair's,
 * `pairFirst`); a block with nothing yet says so or offers its first action.
 * Only what is about the person comes and goes: a debt, a goalkeeper's card,
 * an organizer's tools.
 */
export function GroupHome({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  useAskHomeAhead(groupId, viewerId)
  /* The stories' and the ability card's code comes with the data, not after the home is drawn (both are idempotent imports). */
  void loadPulse()
  void loadAbilities()
  const group = useGroup(groupId)
  if (!group) return null
  return <Home group={group} viewerId={viewerId} />
}

function Home({ group, viewerId }: { group: Group; viewerId: PlayerId }) {
  const intl = useIntl()
  const groupId = group.id
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const form = useGroupForm(groupId)
  /* The to-dos' money comes when it comes: the home never waits for it. */
  const money = useGroupMoneyUnwaited(useWholeMoneyInput(groupId))
  const source = useRecent(groupId)
  const { can, standing } = useStanding(groupId, viewerId)
  const access = ledgerAccess(standing, group.ledger)
  const quick = useQuickActions(group)
  const idle = useIdle()
  /*
   * One order picks the pelada the home leads with, the last one played and
   * the one never recorded, so the block and the to-do list agree.
   */
  const { lead, next, last, unrecorded, sessions, competitions, first } = useMemo((): {
    lead: RecentSession | undefined
    next: Session | undefined
    last: Session | undefined
    unrecorded: Session | undefined
    sessions: Session[]
    competitions: Competition[]
    first: PairFirst
  } => {
    if (source.status === 'loading') {
      return {
        lead: undefined,
        next: undefined,
        last: undefined,
        unrecorded: undefined,
        sessions: [],
        competitions: [],
        first: 'sessions',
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
      /* The lead pelada has its own card; the rest are the peladas screen's cards. */
      sessions: source.sessions.filter((item) => item !== lead).map((item) => item.session),
      competitions: source.competitions.map((item) => item.competition),
      first: pairFirst(ordered, source.competitions),
    }
  }, [source])
  const leadItems = useMemo(() => (lead === undefined ? [] : [lead]), [lead])
  const leadFacts = useFacts(
    groupId,
    leadItems,
    source.status === 'ready' ? source.served : undefined,
  )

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

  /* Only the cards someone holds are a game: with none, the block says so. */
  const today = useToday()
  const held = useMemo(
    () => deckOf(memberships, players, today).held,
    [memberships, players, today],
  )

  const top = useMemo(() => topRated(form.ratings, players), [form.ratings, players])
  const members = useMemo(
    () => new Set(memberships.map((membership) => membership.playerId)),
    [memberships],
  )
  /* Nobody in charge: only an erasure by the operator leaves a group so (decision C). */
  const orphaned =
    memberships.length > 0 && !memberships.some((membership) => membership.role === 'admin')

  const viewer = players.get(viewerId)
  /* Positive: the person owes the group. The shell's own answer, so the banner and the badge agree. */
  const balance = useMyGroups().find((mine) => mine.group.id === groupId)?.myBalance
  /* Only a debt shows: what the group owes back is the caixa's to say. */
  const owed = balance !== undefined && balance > 0 ? Centavos.parse(balance) : undefined
  const manages = can('session.manage')
  const isKeeper = viewer !== undefined && lineOf(viewer.position) === 'goalkeeper'
  const todos = useTodos({
    group,
    viewerId,
    can,
    next,
    roster: nextRoster,
    unrecorded,
    memberships,
    money,
    lastPoll: ranksLast ? lastPoll : undefined,
    lastSession: last,
    keeper: isKeeper,
    served: source.status === 'ready' ? source.served : undefined,
  })

  const sessionsBlock = (
    <Sessions
      groupId={groupId}
      sessions={sessions}
      ratings={form.ratings}
      onSchedule={
        manages
          ? () => {
              quick.open('session')
            }
          : undefined
      }
    >
      {lead === undefined ? null : (
        <NextSession
          item={lead}
          facts={leadFacts.get(keyOf(lead))}
          viewerId={viewerId}
          manages={manages}
        />
      )}
    </Sessions>
  )
  const competitionsBlock = (
    <Competitions
      groupId={groupId}
      competitions={competitions}
      canCreate={can('competition.manage')}
    />
  )

  return (
    <Screen
      group={group}
      title={intl.formatMessage(
        { id: 'home.greeting' },
        { name: viewer ? displayName(viewer) : '' },
      )}
    >
      <div className="@container flex flex-col gap-6">
        <QuickActionsStrip quick={quick} className="-mx-4 px-4 md:mx-0 md:flex-wrap md:px-0" />

        {/* A phone reads one column in the order of the rail's Resumo card. */}
        <div className="flex flex-col gap-6 @3xl/screen:grid @3xl/screen:grid-cols-3 @3xl/screen:items-start @3xl/screen:gap-8">
          <div className="contents @3xl/screen:col-span-2 @3xl/screen:flex @3xl/screen:flex-col @3xl/screen:gap-6">
            {orphaned ? (
              <div className="order-first @3xl/screen:order-none">
                <NoOrganizer />
              </div>
            ) : null}
            {owed !== undefined && owed > 0 ? (
              <div className="order-first @3xl/screen:order-none">
                <DebtBanner groupId={groupId} owed={owed} />
              </div>
            ) : null}
            {/* Always there, even empty: the rail's Resumo card lands on it. */}
            <div id={homeSections.recent} className="order-1 scroll-mt-24 @3xl/screen:order-none">
              {source.status === 'loading' ? (
                recentSkeleton
              ) : (
                <div className="@container/pair">
                  <div
                    className="grid grid-cols-1 gap-6 @3xl/pair:grid-cols-2 @3xl/pair:items-start"
                    data-testid="home-pair"
                    data-first={first}
                  >
                    {first === 'sessions' ? sessionsBlock : competitionsBlock}
                    {first === 'sessions' ? competitionsBlock : sessionsBlock}
                  </div>
                </div>
              )}
            </div>
            <div className="order-2 @3xl/screen:order-none">
              <Todos todos={todos} groupId={groupId} seesLedger={access.sees !== 'none'} />
            </div>
            <div className="order-5 @3xl/screen:order-none">
              <PlayersSection groupId={groupId} seesTies={can('ties.view')} />
            </div>
            {/* A group with no finished day, as the server counted them, has no stories yet: the section says so. */}
            <div className="order-7 @3xl/screen:order-none">
              {source.status === 'ready' && source.served?.days.size === 0 ? (
                <Section
                  title={intl.formatMessage({ id: 'home.pulse.title' })}
                  help={intl.formatMessage({ id: 'home.pulse.help' })}
                >
                  <EmptyBlock testId="pulse-empty">
                    <FormattedMessage id="home.pulse.empty" />
                  </EmptyBlock>
                </Section>
              ) : idle ? (
                <Suspense fallback={pulseSkeleton}>
                  <PulseSection groupId={groupId} viewerId={viewerId} players={players} />
                </Suspense>
              ) : (
                pulseSkeleton
              )}
            </div>
            <div className="order-4 @3xl/screen:order-none">
              <PlacesSection groupId={groupId} />
            </div>
          </div>
          <div className="contents @3xl/screen:flex @3xl/screen:flex-col @3xl/screen:gap-6">
            {isKeeper ? (
              <div className="order-3 empty:hidden @3xl/screen:order-none">
                <KeeperCard playerId={viewerId} />
              </div>
            ) : null}
            <div className="order-3 @3xl/screen:order-none">
              {/* The server's answer: the rest of the home does not wait for it. */}
              <Suspense fallback={myNumbersSkeleton}>
                <MyNumbers groupId={groupId} viewerId={viewerId} />
              </Suspense>
            </div>
            <div className="order-8 @3xl/screen:order-none">
              {/* Not there yet is not "none played": the empty block waits for the answer. */}
              {source.status === 'loading' ? (
                recapSkeleton
              ) : last ? (
                <RecapCard
                  session={last}
                  day={source.served?.days.get(last.id)}
                  players={players}
                />
              ) : (
                <Section title={intl.formatMessage({ id: 'home.recap.title' })}>
                  <EmptyBlock testId="recap-empty">
                    <FormattedMessage id="home.recap.empty" />
                  </EmptyBlock>
                </Section>
              )}
            </div>
            <div className="order-9 @3xl/screen:order-none">
              <Section
                title={intl.formatMessage({ id: 'home.ranking.title' })}
                action={
                  <HeaderLinks>
                    <Link
                      to="/app/grupo/$groupId/ranking"
                      params={{ groupId }}
                      className={headerLinkClass}
                      data-testid="home-ranking"
                    >
                      <FormattedMessage id="common.seeAll" />
                    </Link>
                  </HeaderLinks>
                }
              >
                {top.length === 0 ? (
                  <EmptyBlock testId="home-ranking-empty">
                    <FormattedMessage id="home.ranking.empty" />
                  </EmptyBlock>
                ) : (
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
                )}
              </Section>
            </div>
            <div className="order-10 @3xl/screen:order-none">
              <Suspense fallback={abilitiesSkeleton}>
                <AbilitiesTeaser
                  groupId={groupId}
                  viewerId={viewerId}
                  held={held}
                  ratings={form.ratings}
                />
              </Suspense>
            </div>
            {can('ties.view') ? (
              <div className="order-11 @3xl/screen:order-none">
                <AffinitySection groupId={groupId} players={players} members={members} />
              </div>
            ) : null}
            <div className="order-12 @3xl/screen:order-none">
              <RatingMoves groupId={groupId} overallChanges={form.overallChanges} />
            </div>
          </div>
        </div>
      </div>
      {quick.sheets}
    </Screen>
  )
}
