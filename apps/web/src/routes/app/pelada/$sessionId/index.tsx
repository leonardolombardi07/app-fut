import { fillOf, ledgerAccess, type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import {
  answerSession,
  coreSubject,
  daySubject,
  setSessionDescription,
  useAskAhead,
  useAskDayLedger,
  useGroup,
  useInvites,
  useMemberships,
  useNewestMediaOf,
  usePlayers,
  useSession,
  useViewer,
} from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { MediaHighlights } from '../../-shared/media/media-highlights'
import { NotFound } from '../../-shared/not-found'
import { SessionReviewsCard } from '../../-shared/reviews/session-reviews-card'
import { Section } from '../../-shared/screen'
import { AboutCard } from '../../-shared/about/about-card'
import { AnswerPanel } from '../../-shared/session-panel'
import { AttributeTable } from '../../-shared/skill/attribute-table/attribute-table'
import { DaySummaryCard } from './-shared/day-summary'
import { DayTableCard } from './-shared/day-table'
import { KeeperCard } from './-shared/keeper-card'
import { useSessionMediaScope } from './-shared/media-scope'
import { type SessionPlay } from './-shared/use-session-play'
import { useRecording } from './-shared/recording/use-recording'
import { SessionHub } from './-shared/session-hub'
import { useTeamPages } from './-shared/team-link'
import { useSessionAccess } from './-shared/use-session-access'
import { useSessionDay } from './-shared/use-session-day'
import { AddGuestSheet } from './-shared/presence/add-guest-sheet'
import { NobodyYet } from './-shared/presence/nobody-yet'
import { SessionSkeleton } from './-index/session-skeleton'
import { AreaLink, DayStripCard, LatestMatchesCard, LedgerCard } from './-index/day-cards'
import { useOpenParticipants } from './-shared/presence/participants-side'
import { PresenceButton, unansweredCount } from './-shared/presence/presence'
import { QuickActions, hasQuickActions } from './-index/quick-actions'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/')({
  head: () => pageHead({ title: 'meta.session.overview.title' }),
  component: SessionScreen,
})

function SessionScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <SessionLoading session={session} />
}

function SessionLoading({ session }: { session: Session }) {
  const group = useGroup(session.groupId)
  const viewer = useViewer()
  /* The day's money travels beside the day's other reads, not after them. */
  useAskDayLedger(session.groupId, session.id, viewer.playerId)
  /* So does the answer panel's profile, which mounts below the reads that wait (C26.1, an invitation's first visit). */
  useAskAhead(
    'trustProfile',
    group !== undefined && session.status === 'scheduled'
      ? { groupId: session.groupId, playerIds: [viewer.playerId] }
      : undefined,
  )
  return (
    <Suspense fallback={<SessionSkeleton session={session} group={group} />}>
      <SessionDetail session={session} />
    </Suspense>
  )
}

function SessionDetail({ session }: { session: Session }) {
  const { id: sessionId, groupId } = session
  const intl = useIntl()
  const group = useGroup(groupId)
  const day = useSessionDay(session)
  const { viewer, can, standing, roster, form, play, squad } = day
  const access = useSessionAccess(session)
  const players = usePlayers([daySubject(sessionId), coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const invites = useInvites(groupId)
  const teamPages = useTeamPages(session)
  const recording = useRecording(day)
  const [guestOpen, setGuestOpen] = useState(false)
  const openParticipants = useOpenParticipants(sessionId)
  const tableRows = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return squad.pool.map(({ player }) => ({ player, membership: byPlayer.get(player.id) }))
  }, [memberships, squad.pool])

  if (!group) return <NotFound />

  const sessionInvite = invites.find((invite) => invite.sessionId === session.id)

  const member = access === 'member'
  /* What was played is for whoever was there; someone looking at an open call sees none of it. */
  const seesDay = access !== 'visitor'
  const manages = can('session.manage') && session.status !== 'cancelled'
  const ahead = session.status === 'scheduled'
  /* Only an organizer can confirm for someone, and only while answers are open. */
  const unanswered = manages && ahead ? unansweredCount(roster, memberships) : undefined
  const money = member && ledgerAccess(standing, group.ledger).manage
  /* The header says how many confirmed; the card says what that leaves. */
  const progress =
    session.capacity === undefined
      ? intl.formatMessage({ id: 'session.presence.open' })
      : intl.formatMessage(
          { id: 'session.coming.left' },
          { count: Math.max(0, session.capacity - fillOf(roster).taken) },
        )
  /* Beside the screen, so the overview stays usable while the list is filled. */
  function openPresence() {
    openParticipants?.()
  }

  /*
   * When, where and how many are the header's; once the day started, its
   * status is too, so nothing is left for a card of its own.
   */
  const coming = ahead ? (
    <Card key="coming" className="flex flex-col gap-3" data-testid="session-hero">
      <AnswerPanel session={session} group={group} roster={roster} viewerId={viewer.playerId} />
      <PresenceButton
        roster={roster}
        players={players}
        label={progress}
        unanswered={unanswered}
        onOpen={openPresence}
      />
      {roster.waitlist.length === 0 && roster.out.length === 0 ? null : (
        <p className="text-sm text-text-muted">
          {roster.waitlist.length === 0 ? null : (
            <FormattedMessage
              id="session.waitlist.count"
              values={{ count: roster.waitlist.length }}
            />
          )}
          {roster.waitlist.length === 0 || roster.out.length === 0 ? null : dot}
          {roster.out.length === 0 ? null : (
            <FormattedMessage id="session.out.count" values={{ count: roster.out.length }} />
          )}
        </p>
      )}
    </Card>
  ) : null

  /*
   * Someone from outside, once the day started: none of the day's cards are
   * theirs, so the page says why (the resenha, when there is one, is a tab).
   */
  const outside =
    session.status !== 'scheduled' && !seesDay ? (
      <Card key="outside" data-testid="session-outside">
        <p className="text-sm text-text-muted">
          <FormattedMessage id={`session.outside.${session.status}`} />
        </p>
      </Card>
    ) : null

  const actions = hasQuickActions(day, money) ? (
    <QuickActions
      key="actions"
      day={day}
      recording={recording}
      money={money}
      inviteId={sessionInvite?.id}
      onAddGuest={() => {
        setGuestOpen(true)
      }}
      onOpenList={openPresence}
    />
  ) : null
  const keeper = (
    <KeeperCard key="keeper" session={session} manages={manages} viewerId={viewer.playerId} />
  )
  const matches = seesDay ? (
    <LatestMatchesCard key="matches" sessionId={sessionId} play={play} pages={teamPages} />
  ) : null
  const table = seesDay ? (
    <DayTableCard
      key="table"
      table={play.table}
      leaders={play.leaders}
      sessionId={sessionId}
      pages={teamPages}
    />
  ) : null
  const numbers =
    seesDay && play.day.detail !== 'none' ? (
      <DaySummaryCard
        key="numbers"
        play={play}
        squad={squad}
        footer={
          <AreaLink area="stats" sessionId={sessionId}>
            <FormattedMessage id="session.card.stats" />
          </AreaLink>
        }
      />
    ) : null
  const ledger = member ? <LedgerCard key="ledger" session={session} money={money} /> : null
  /* Right after the day is when people remember how everyone played. */
  const reviews =
    member && session.status === 'finished' ? (
      <SessionReviewsCard key="reviews" session={session} play={play} />
    ) : null
  /* Organizers see it empty too, as the place to write it; a called-off day takes no more words. */
  const writesAbout = manages
  const about =
    seesDay && (session.description !== undefined || writesAbout) ? (
      <AboutCard
        key="about"
        description={session.description}
        editable={writesAbout}
        words={{
          title: intl.formatMessage({ id: 'session.about.title' }),
          help: intl.formatMessage({ id: 'session.about.empty' }),
          placeholder: intl.formatMessage({ id: 'session.about.placeholder' }),
        }}
        onSave={(description) => setSessionDescription({ sessionId, description })}
      />
    ) : null

  /* The teams have no card of their own: the day's table already names them. */
  const cards: ReactNode[] =
    session.status === 'scheduled'
      ? [ledger, coming, about, keeper, matches, table, numbers]
      : session.status === 'live'
        ? [outside, ledger, matches, table, numbers, about, keeper]
        : [outside, ledger, reviews, matches, about, table, numbers, keeper]

  return (
    <SessionHub session={session} tab="overview" squad={squad}>
      {seesDay && session.status === 'live' && play.matches.length > 0 ? (
        <DayStripCard day={day} />
      ) : null}
      {/*
        What to do next leads, in a column of its own that is wider than the
        others, so its buttons have room; beside it the cards run down in
        columns that each fill from the top, so a short card never leaves a
        hole beside a tall one and no column is left near empty. The order is
        also the order a phone, a reader and the keyboard go through them.
      */}
      <div
        className={cn(
          'flex flex-col gap-4',
          actions !== null &&
            '@3xl/hub:grid @3xl/hub:grid-cols-2 @3xl/hub:items-start @6xl/hub:grid-cols-5',
        )}
        data-testid="session-cards"
      >
        {actions === null ? null : <div className="@6xl/hub:col-span-2">{actions}</div>}
        <div
          className={cn(
            'columns-1 gap-4 [&>*]:mb-4 [&>*]:break-inside-avoid [&>*:last-child]:mb-0',
            actions === null
              ? '@3xl/hub:columns-2 @6xl/hub:columns-3'
              : '@6xl/hub:col-span-3 @6xl/hub:columns-2',
          )}
        >
          {cards}
        </div>
      </div>

      {member ? <DayMedia session={session} play={play} offerWhenEmpty={!ahead} /> : null}

      {member ? (
        <Section
          title={intl.formatMessage({ id: 'players.title' })}
          help={intl.formatMessage({
            id: can('ratings.edit') ? 'players.hint.edit' : 'players.hint.view',
          })}
        >
          {tableRows.length === 0 ? (
            <NobodyYet sessionId={session.id} />
          ) : (
            <AttributeTable
              rows={tableRows}
              ratings={form.ratings}
              changes={form.overallChanges}
              diffs={form.attributeDiffs}
              editable={can('ratings.edit')}
              caption={intl.formatMessage({ id: 'players.title' })}
            />
          )}
        </Section>
      ) : seesDay ? (
        /* Played from outside: the group's ratings are its members', and the block says so. */
        <Section title={intl.formatMessage({ id: 'players.title' })}>
          <Card className="flex flex-col gap-2 p-4" data-testid="session-players-outside">
            <p className="text-sm text-text-muted">
              <FormattedMessage id="players.outside" />
            </p>
            <AreaLink area="players" sessionId={sessionId}>
              <FormattedMessage id="players.outside.open" />
            </AreaLink>
          </Card>
        </Section>
      ) : null}

      {can('board.operate') && session.status !== 'cancelled' ? recording.sheets : null}
      <AddGuestSheet
        groupId={groupId}
        open={guestOpen}
        onOpenChange={setGuestOpen}
        onAdded={(playerId) => {
          /* In the group first (the sheet), then on the list: the second only once the first held. */
          void answerSession({ sessionId, playerId, answer: 'in' })
        }}
      />
    </SessionHub>
  )
}

/**
 * The day's newest photos and videos: the group's history, so members alone
 * read it; a player hired for the day, or a visitor, never asks for it.
 */
function DayMedia({
  session,
  play,
  offerWhenEmpty,
}: {
  session: Session
  play: SessionPlay
  offerWhenEmpty: boolean
}) {
  const intl = useIntl()
  const scope = useSessionMediaScope(session, play)
  const media = useNewestMediaOf(session.groupId, scope.context)
  return (
    <MediaHighlights
      scope={scope}
      media={media}
      title={intl.formatMessage({ id: 'media.rail.title' })}
      all={{ to: '/app/pelada/$sessionId/midia', params: { sessionId: session.id } }}
      offerWhenEmpty={offerWhenEmpty}
    />
  )
}
