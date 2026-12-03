import { ledgerAccess, type Session } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Share2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import {
  addPlayers,
  answerSession,
  createInvite,
  useGroup,
  useInvites,
  useMemberships,
  usePlayers,
  useMediaOf,
  useSession,
  useVenues,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { MediaHighlights } from '../../-shared/media/media-highlights'
import { NotFound } from '../../-shared/not-found'
import { Section } from '../../-shared/screen'
import { AnswerPanel, SessionSummary, sessionWhen } from '../../-shared/session-panel'
import { AttributeTable } from '../../-shared/skill/attribute-table/attribute-table'
import { DaySummaryCard } from './-shared/day-summary'
import { DayTableCard } from './-shared/day-table'
import { KeeperCard } from './-shared/keeper-card'
import { useSessionMediaScope } from './-shared/media-scope'
import { useRecording } from './-shared/recording/use-recording'
import { SessionHub } from './-shared/session-hub'
import { useTeamPages } from './-shared/team-link'
import { useSessionAccess } from './-shared/use-session-access'
import { useSessionDay } from './-shared/use-session-day'
import { AddGuestSheet } from './-index/add-guest-sheet'
import { SessionMenu } from './-index/delete-session'
import { AboutCard, AreaLink, LatestMatchesCard, LedgerCard, TeamsCard } from './-index/day-cards'
import { PresenceButton, PresenceSheet, unansweredCount } from './-index/presence'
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
  return <SessionDetail session={session} />
}

/*
 * The pelada at a glance, and the way into each of its areas. What leads
 * follows the day: before it, the answer and who comes; while it is played,
 * the match rolling; afterwards, how it went. The list of who comes is one tap
 * away instead of a column, so the day's cards have the room.
 */
function SessionDetail({ session }: { session: Session }) {
  const { id: sessionId, groupId } = session
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(groupId)
  const day = useSessionDay(session)
  const { viewer, can, standing, roster, insights, play, squad } = day
  const access = useSessionAccess(session)
  const players = usePlayers()
  const venues = useVenues()
  const memberships = useMemberships(groupId)
  const invites = useInvites(groupId)
  const teamPages = useTeamPages(session)
  const recording = useRecording(day)
  const mediaScope = useSessionMediaScope(session, play)
  const media = useMediaOf(groupId, mediaScope.context)
  const [guestOpen, setGuestOpen] = useState(false)
  const [presenceOpen, setPresenceOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const tableRows = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return squad.pool.map(({ player }) => ({ player, membership: byPlayer.get(player.id) }))
  }, [memberships, squad.pool])

  if (!group) return <NotFound />

  const when = sessionWhen(intl, format, session)
  const venue = venues.find((row) => row.id === session.venueId)
  const sessionInvite = invites.find((invite) => invite.sessionId === session.id)

  async function share() {
    if (!group) return
    const inviteId =
      sessionInvite?.id ??
      (await createInvite({ groupId: group.id, sessionId: session.id, requires: 'nothing' }))
    if (inviteId === undefined) return
    const url = absoluteUrl(`/i/${inviteId}`)
    const outcome = await shareOrCopy({
      url,
      text: intl.formatMessage({ id: 'session.share.message' }, { group: group.name, when, url }),
    })
    if (outcome === 'copied') {
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 2500)
    }
  }

  const member = access === 'member'
  /* What was played is for whoever was there; someone looking at an open call sees none of it. */
  const seesDay = access !== 'visitor'
  const manages = can('session.manage') && session.status !== 'cancelled'
  const ahead = session.status === 'scheduled'
  /* Only an organizer can confirm for someone, and only while answers are open. */
  const unanswered = manages && ahead ? unansweredCount(roster, memberships) : undefined
  const money = member && ledgerAccess(standing, group.ledger).manage
  const progress =
    session.capacity === undefined
      ? intl.formatMessage({ id: 'session.progress.open' }, { confirmed: roster.confirmed.length })
      : intl.formatMessage(
          { id: 'session.progress' },
          { confirmed: roster.confirmed.length, capacity: session.capacity },
        )
  function openPresence() {
    setPresenceOpen(true)
  }

  /* Before the day: the answer leads, in full. */
  const hero = (
    <Card key="hero" className="flex flex-col gap-4" data-testid="session-hero">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">{group.name}</p>
      <SessionSummary session={session} roster={roster} venue={venue} />
      <PresenceButton
        roster={roster}
        players={players}
        label={intl.formatMessage({ id: 'session.presence.open' })}
        unanswered={unanswered}
        onOpen={openPresence}
      />
      <AnswerPanel
        session={session}
        group={group}
        roster={roster}
        viewerId={viewer.playerId}
        insights={insights}
      />
    </Card>
  )

  /* Once it started the header already says when and where: one line is enough. */
  const strip = (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="session-hero">
      <AnswerPanel
        session={session}
        group={group}
        roster={roster}
        viewerId={viewer.playerId}
        insights={insights}
      />
      <p className="min-w-0 flex-1 basis-56 text-sm text-text-muted">
        {when}
        {venue === undefined ? null : (
          <>
            {dot}
            <Link
              to="/app/campo/$venueId"
              params={{ venueId: venue.id }}
              data-testid="venue-link"
              className="underline underline-offset-4"
            >
              <FormattedMessage
                id="session.venue"
                values={{ venue: venue.name, neighborhood: venue.neighborhood }}
              />
            </Link>
          </>
        )}
      </p>
      <PresenceButton
        roster={roster}
        players={players}
        label={progress}
        className="max-sm:w-full"
        onOpen={openPresence}
      />
      {session.status === 'finished' ? (
        <Link
          to="/app/pelada/$sessionId/resenha"
          params={{ sessionId }}
          data-testid="open-recap"
          className={cn(buttonClass({ size: 'sm' }), 'max-sm:w-full')}
        >
          <FormattedMessage id="session.recap.open" />
        </Link>
      ) : null}
    </Card>
  )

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
    />
  ) : null
  const keeper = (
    <KeeperCard key="keeper" session={session} manages={manages} viewerId={viewer.playerId} />
  )
  const matches = seesDay ? (
    <LatestMatchesCard key="matches" sessionId={sessionId} play={play} pages={teamPages} />
  ) : null
  const table = seesDay ? (
    <DayTableCard key="table" table={play.table} sessionId={sessionId} pages={teamPages} />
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
  const teams = seesDay ? (
    <TeamsCard key="teams" sessionId={sessionId} play={play} pages={teamPages} />
  ) : null
  const ledger = member ? <LedgerCard key="ledger" session={session} /> : null
  const about =
    seesDay && session.description !== undefined ? (
      <AboutCard key="about" description={session.description} />
    ) : null

  /*
   * One grid, ordered by what matters at this point of the day. What an
   * organizer runs the day with, the actions and the caixa, always leads.
   */
  const cards: ReactNode[] =
    session.status === 'scheduled'
      ? [actions, ledger, hero, about, keeper, matches, table, numbers, teams]
      : session.status === 'live'
        ? [actions, ledger, matches, table, numbers, about, teams, keeper]
        : [actions, ledger, matches, about, table, numbers, teams, keeper]

  return (
    <SessionHub
      session={session}
      tab="overview"
      actions={
        <>
          <IconButton
            label={intl.formatMessage({ id: 'session.share.copy' })}
            data-testid="session-share"
            /* An organizer's phone shares from the menu beside it, which has the room. */
            className={can('session.manage') ? 'max-sm:hidden' : undefined}
            onClick={() => {
              void share()
            }}
          >
            <Share2 aria-hidden="true" />
          </IconButton>
          {can('session.manage') ? (
            <SessionMenu
              session={session}
              onShare={() => {
                void share()
              }}
            />
          ) : null}
        </>
      }
    >
      <p role="status" className={copied ? 'text-center text-sm font-semibold' : 'sr-only'}>
        {copied ? <FormattedMessage id="common.copied" /> : null}
      </p>

      {ahead ? null : strip}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3 [&>*]:min-w-0">
        {cards}
      </div>

      {/* The day's best moments across the page, under the cards an organizer runs the day with. */}
      {seesDay ? (
        <MediaHighlights
          scope={mediaScope}
          media={media}
          title={intl.formatMessage({ id: 'media.rail.title' })}
          all={{ to: '/app/pelada/$sessionId/midia', params: { sessionId } }}
          offerWhenEmpty={!ahead}
        />
      ) : null}

      {member ? (
        <Section title={intl.formatMessage({ id: 'players.title' }, { count: tableRows.length })}>
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id={can('ratings.edit') ? 'players.hint.edit' : 'players.hint.view'}
            />
          </p>
          {tableRows.length === 0 ? (
            <EmptyState title={intl.formatMessage({ id: 'presence.empty' })} />
          ) : (
            <AttributeTable
              rows={tableRows}
              ratings={insights.ratings}
              changes={insights.overallChanges}
              diffs={insights.attributeDiffs}
              editable={can('ratings.edit')}
              caption={intl.formatMessage({ id: 'players.title' }, { count: tableRows.length })}
            />
          )}
        </Section>
      ) : null}

      <PresenceSheet
        open={presenceOpen}
        onOpenChange={setPresenceOpen}
        session={session}
        roster={roster}
        players={players}
        memberships={memberships}
        unanswered={unanswered}
      />
      {can('board.operate') && session.status !== 'cancelled' ? recording.sheets : null}
      <AddGuestSheet
        open={guestOpen}
        onOpenChange={setGuestOpen}
        onAdd={(guest) => {
          /* Add the guest, then confirm them: two commands, the second only if the first held. */
          void addPlayers(
            {
              groupId,
              players: [
                {
                  firstName: guest.firstName,
                  ...(guest.lastName === '' ? {} : { lastName: guest.lastName }),
                  ...(guest.goalkeeper ? { position: 'goalkeeper' as const } : {}),
                },
              ],
            },
            /* Their answer follows, and undoing the first of the two would leave half. */
            { undoable: false },
          ).then((added) => {
            const playerId = added?.[0]
            if (playerId === undefined) return
            setGuestOpen(false)
            void answerSession({ sessionId, playerId, answer: 'in' })
          })
        }}
      />
    </SessionHub>
  )
}
