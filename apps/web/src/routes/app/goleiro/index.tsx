import {
  agreedPrice,
  takesPrice,
  type OpenCall,
  type PlayerApplication,
  PersonId,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  useOwnSubjects,
  useCallSessions,
  type CallGroup,
  type CallSession,
  useMembershipsOf,
  useMyCalls,
  useNetworkCards,
  useNow,
  usePersonPlayers,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { OrganizerContact } from '../-shared/hiring/offer-facts'
import { MyApplication, OfferAnswer } from '../-shared/hiring/offer-answer'
import { NotFound } from '../-shared/not-found'
import { Screen, Section } from '../-shared/screen'
import { GroupMark } from '../-shared/group-mark'
import { sessionWhen } from '../-shared/session-panel'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/goleiro/')({
  head: () => pageHead({ title: 'meta.keeper.title' }),
  component: KeeperScreen,
})

type SessionCall = Extract<OpenCall, { kind: 'session' }>
type Row = {
  call: SessionCall
  session: CallSession
  application: PlayerApplication | undefined
  /** The keeper is in the calling group: its pelada page is theirs to open. */
  member: boolean
  /** The calling group's name and look, as the query gives them to someone outside it. */
  group: CallGroup | undefined
}

/*
 * A hired keeper often has no group of their own, so nothing here reads a
 * home group, nor the list of calls, which holds their own groups' alone: the
 * calls come by query (`myCalls`), with only the keeper's own answers.
 */
function KeeperScreen() {
  const intl = useIntl()
  const viewer = useViewer()
  const players = usePersonPlayers(PersonId.parse(viewer.accountId))
  const { calls } = useMyCalls()
  /* Answers to calls name the person, not one of their Players (`namedOutside`). */
  const ids = useMemo(
    () => new Set<PlayerId>([viewer.accountId, ...players.map((row) => row.id)]),
    [viewer.accountId, players],
  )
  const player = keeperPlayer(players, viewer.playerId)
  if (!player) return <NotFound />
  const involved = calls.some(
    (call) => takesPrice(call) && call.applications.some((row) => ids.has(row.playerId)),
  )
  if (player.position !== 'goalkeeper' && !involved) {
    return (
      <Screen title={intl.formatMessage({ id: 'keeper.title' })} back={{ to: '/app/voce' }}>
        <EmptyState title={intl.formatMessage({ id: 'keeper.notKeeper' })} />
      </Screen>
    )
  }
  return <Keeper playerId={player.id} ids={ids} />
}

/**
 * Which of a person's Players the page is about, one per group: one who keeps
 * goal, the one in the group in view first; else the one in that group; else any.
 */
function keeperPlayer(players: readonly Player[], inView: PlayerId): Player | undefined {
  const keepers = players.filter((row) => row.position === 'goalkeeper')
  return (
    keepers.find((row) => row.id === inView) ??
    keepers[0] ??
    players.find((row) => row.id === inView) ??
    players[0]
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border px-1.5 py-3 text-center sm:px-3">
      <p className="font-display text-4xl leading-none">{value}</p>
      <p className="mt-1 text-xs font-semibold break-words text-text-muted uppercase sm:tracking-wide">
        {label}
      </p>
    </div>
  )
}

function Keeper({
  playerId,
  ids,
}: {
  /** The Player whose reputation the page shows. */
  playerId: PlayerId
  /** Every id the person answers calls under. */
  ids: ReadonlySet<PlayerId>
}) {
  const intl = useIntl()
  const format = useFormat()
  const { calls, groups } = useMyCalls()
  /* Calls come from every group: their peladas are read by query, not from the lists. */
  const byId = useCallSessions(calls)
  const memberships = useMembershipsOf(playerId, useOwnSubjects())
  const asked = useMemo(() => [playerId], [playerId])
  const card = useNetworkCards(asked).get(playerId)
  const reliability = card?.reliability ?? null
  const at = useNow()

  const { invited, offers, waiting, booked } = useMemo(() => {
    const mine = new Set(memberships.map((row) => row.groupId))
    const rows: Row[] = calls.flatMap((call) => {
      if (call.kind !== 'session' || !takesPrice(call)) return []
      const session = byId.get(call.sessionId)
      if (session?.status !== 'scheduled' || session.startsAt <= at) return []
      const application = call.applications.find((row) => ids.has(row.playerId))
      return [
        {
          call,
          session,
          application,
          member: mine.has(call.groupId),
          group: groups.get(call.groupId),
        },
      ]
    })
    rows.sort((a, b) => a.session.startsAt.localeCompare(b.session.startsAt))
    function status(row: Row) {
      return row.application?.status
    }
    return {
      invited: rows.filter((row) => status(row) === 'invited'),
      /* Open offers from groups the keeper is not in: their own group answers them there. */
      offers: rows.filter(
        (row) =>
          (row.application === undefined || status(row) === 'withdrawn') &&
          row.call.status === 'open' &&
          !mine.has(row.call.groupId),
      ),
      waiting: rows.filter((row) => status(row) === 'pending'),
      booked: rows.filter((row) => status(row) === 'accepted'),
    }
  }, [calls, groups, byId, memberships, ids, at])

  return (
    <Screen
      title={intl.formatMessage({ id: 'keeper.title' })}
      back={{ to: '/app/voce' }}
      className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10"
    >
      <div className="flex min-w-0 flex-col gap-6">
        <Section title={intl.formatMessage({ id: 'keeper.reputation' })}>
          <div className="grid grid-cols-3 gap-2" data-testid="keeper-reputation">
            <Tile
              label={intl.formatMessage({ id: 'keeper.games' })}
              value={String(card?.days ?? 0)}
            />
            <Tile
              label={intl.formatMessage({ id: 'keeper.reliability' })}
              value={reliability === null ? unknownValue : format.percent(reliability)}
            />
            <Tile
              label={intl.formatMessage({ id: 'hire.card.hired' })}
              value={String(card?.booked ?? 0)}
            />
          </div>
        </Section>

        <Section
          title={intl.formatMessage({ id: 'keeper.bookings' })}
          action={<FormattedMessage id="hire.agenda.count" values={{ count: booked.length }} />}
        >
          {booked.length === 0 ? (
            <EmptyState title={intl.formatMessage({ id: 'keeper.bookings.empty' })} />
          ) : (
            <ul className="flex flex-col gap-3" data-testid="keeper-bookings">
              {booked.map((row) => (
                <li key={row.call.id}>
                  <OfferRow row={row}>
                    {row.application === undefined ? null : (
                      <MyApplication call={row.call} application={row.application} />
                    )}
                    <OrganizerContact callId={row.call.id} />
                  </OfferRow>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Card className="flex flex-col gap-2">
          <p className="font-semibold">
            <FormattedMessage id="keeper.payout.title" />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="hire.payout.description" />
          </p>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {invited.length === 0 ? null : (
          <Section title={intl.formatMessage({ id: 'hire.agenda.invited' })}>
            <ul className="flex flex-col gap-3" data-testid="keeper-invitations">
              {invited.map((row) => (
                <li key={row.call.id}>
                  <OfferRow row={row}>
                    <OfferAnswer call={row.call} invited />
                  </OfferRow>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {waiting.length === 0 ? null : (
          <Section title={intl.formatMessage({ id: 'hire.agenda.waiting' })}>
            <ul className="flex flex-col gap-3" data-testid="keeper-waiting">
              {waiting.map((row) => (
                <li key={row.call.id}>
                  <OfferRow row={row}>
                    {row.application === undefined ? null : (
                      <MyApplication call={row.call} application={row.application} />
                    )}
                  </OfferRow>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title={intl.formatMessage({ id: 'keeper.calls' })}>
          {offers.length === 0 ? (
            <p className="text-text-muted">
              <FormattedMessage id="keeper.calls.empty" />
            </p>
          ) : (
            <ul className="flex flex-col gap-3" data-testid="keeper-offers">
              {offers.map((row) => (
                <li key={row.call.id}>
                  <OfferRow row={row} link>
                    {null}
                  </OfferRow>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </Screen>
  )
}

/** With `link`, the whole card opens the offer in Descobrir, where the keeper answers it. */
function OfferRow({
  row,
  link = false,
  children,
}: {
  row: Row
  link?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const group = row.group
  /* Named by the served day: the keeper holds no subject of a group that is not theirs. */
  const venue = row.session.venue
  const price =
    row.application === undefined ? row.call.pays : agreedPrice(row.call, row.application)
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold first-letter:uppercase">
            {sessionWhen(intl, format, row.session)}
          </p>
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-text-muted">
            {group ? (
              <GroupMark
                group={group}
                size="sm"
                zoomable={!link}
                className="size-5 rounded-md text-xs"
              />
            ) : null}
            <span className="truncate">
              {group?.name}
              {venue === undefined ? null : (
                <>
                  {dot}
                  {venue.name}
                </>
              )}
              {dot}
              <FormattedMessage id="hub.size" values={{ size: row.session.playersPerTeam }} />
            </span>
          </p>
        </div>
        <p className="shrink-0 text-lg font-semibold">
          {price === undefined ? <FormattedMessage id="hire.price.free" /> : format.money(price)}
        </p>
      </div>
      {row.call.note === undefined ? null : (
        <p className="text-sm text-text-muted">{row.call.note}</p>
      )}
    </>
  )
  if (link) {
    return (
      <Link
        to="/app/descobrir"
        search={{ ver: row.call.id, papel: 'goleiro' }}
        className="flex min-h-11 flex-col gap-2 rounded-2xl border border-border p-4 hover:bg-surface-muted"
        data-testid={`keeper-offer-${row.call.id}`}
      >
        {body}
      </Link>
    )
  }
  return (
    <Card className="flex flex-col gap-3">
      {body}
      <div className="flex flex-wrap gap-2">
        {/*
          A booked keeper opens their job on the pelada's page, from any group
          (read by query outside it); an offer still being answered from
          outside is told in Descobrir.
        */}
        {row.member || row.application?.status === 'accepted' ? (
          <Link
            to="/app/pelada/$sessionId/goleiro"
            params={{ sessionId: row.session.sessionId }}
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            <FormattedMessage id="hire.agenda.open" />
          </Link>
        ) : (
          <Link
            to="/app/descobrir"
            search={{ ver: row.call.id, papel: 'goleiro' }}
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            <FormattedMessage id="hire.agenda.open" />
          </Link>
        )}
        {venue === undefined ? null : (
          <Link
            to="/app/campo/$venueId"
            params={{ venueId: venue.venueId }}
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            <FormattedMessage id="discover.details.venue" values={{ venue: venue.name }} />
          </Link>
        )}
      </div>
      {children}
    </Card>
  )
}
