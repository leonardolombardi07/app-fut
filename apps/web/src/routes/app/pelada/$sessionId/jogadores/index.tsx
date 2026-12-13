import { type ReviewAbout, type Session } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import {
  coreSubject,
  daySubject,
  useAskGroupFormAndBonds,
  useAttendances,
  useGroup,
  useGroupForm,
  useMemberships,
  useSession,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { dot } from '@/lib/punctuation'
import { NotFound } from '../../../-shared/not-found'
import { Numbers } from '../../../-shared/players/numbers'
import { Players } from '../../../-shared/players/players'
import {
  type PlayersMember,
  type PlayersPerson,
  type PlayersPlace,
  type PlayersRouting,
} from '../../../-shared/players/scope'
import { ScopedPlayersSearch, type PlayersAddress } from '../../../-shared/players/search'
import { dayAbout, useLinkedReview } from '../../../-shared/reviews/eligibility'
import { useSessionStats } from '../../../-shared/stats/use-subject-stats'
import { type Squad } from '../../../-shared/use-squad'
import { NobodyYet } from '../-shared/presence/nobody-yet'
import { SessionHub } from '../-shared/session-hub'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay, useSessionSquad } from '../-shared/use-session-day'

export const Route = createFileRoute('/app/pelada/$sessionId/jogadores/')({
  head: () => pageHead({ title: 'meta.session.players.title' }),
  validateSearch: ScopedPlayersSearch,
  component: PlayersScreen,
})

function PlayersScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <Guarded session={session} />
}

/**
 * Whoever played from outside sees names and numbers only, never how the
 * group rates its people. A called-off day shows the group its people and no
 * numbers.
 */
function Guarded({ session }: { session: Session }) {
  const access = useSessionAccess(session)
  if (access === 'member') return <MemberPlayers session={session} />
  if (access === 'visitor' || session.status === 'cancelled') return <NotFound />
  return <GuestPlayers session={session} />
}

function MemberPlayers({ session }: { session: Session }) {
  /* Both asked at once: the form, then the bonds the review gate reads, wait for one round trip. */
  useAskGroupFormAndBonds(session.groupId)
  const { standing, can, squad, play } = useSessionDay(session)
  /* The players' numbers: the group's served form, read once here and passed down. */
  const insights = useGroupForm(session.groupId)
  const memberships = useMemberships(session.groupId)
  const attendances = useAttendances(session.id)
  /* Reviews from here are about this pelada, unless the reviewer says otherwise. */
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'session', sessionId: session.id }),
    [session.id],
  )
  const day = useMemo(() => dayAbout(session, attendances, play), [attendances, play, session])
  const review = useLinkedReview(session.groupId, about, day)
  const member = useMemo(
    (): PlayersMember | undefined =>
      standing === 'outsider'
        ? undefined
        : { groupId: session.groupId, insights, standing, can, memberships, review },
    [session.groupId, insights, standing, can, memberships, review],
  )
  const people = useMemo((): readonly PlayersPerson[] => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return squad.pool.map(({ player }) => ({ player, membership: byPlayer.get(player.id) }))
  }, [memberships, squad.pool])
  return <SessionPlayers session={session} squad={squad} member={member} people={people} />
}

function GuestPlayers({ session }: { session: Session }) {
  const squad = useSessionSquad(session)
  const people = useMemo(
    (): readonly PlayersPerson[] =>
      squad.pool.map(({ player }) => ({ player, membership: undefined })),
    [squad.pool],
  )
  return <SessionPlayers session={session} squad={squad} member={undefined} people={people} />
}

function SessionPlayers({
  session,
  squad,
  member,
  people,
}: {
  session: Session
  squad: Squad
  member: PlayersMember | undefined
  people: readonly PlayersPerson[]
}) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const group = useGroup(session.groupId)
  const { stats, input } = useSessionStats(session)
  const among = useMemo(() => new Set(squad.poolIds), [squad.poolIds])
  const place: PlayersPlace = {
    scope: 'session',
    subjects: [daySubject(session.id), coreSubject(session.groupId)],
    group,
    ownerName: group?.name ?? '',
    path: `/app/pelada/${session.id}/jogadores`,
    member,
    memberships: member?.memberships ?? [],
    people,
    tiesAmong: among,
    affinityFirst: squad.poolIds,
    noPeople: <NobodyYet sessionId={session.id} />,
  }
  function onSearch(next: Partial<PlayersAddress>): void {
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    })
  }
  const routing: PlayersRouting = { search, onSearch }
  const label = `${format.shortDay(session.startsAt)}${session.name === undefined ? '' : `${dot}${session.name}`}`
  /* A day logged only as a tally has players and no matches: that is numbers too. */
  const played =
    session.status !== 'cancelled' &&
    (stats.totals.matches > 0 || stats.totals.goals > 0 || stats.players.size > 0)

  return (
    <SessionHub session={session} tab="players" squad={squad}>
      <Players
        place={place}
        routing={routing}
        numbers={({ tab, items }) => (
          <Numbers
            place={place}
            routing={routing}
            tab={tab}
            items={items}
            data={{ stats, days: { kind: 'input', input }, range: undefined, oneDay: true }}
            label={label}
            blank={
              played ? undefined : (
                <EmptyState
                  title={intl.formatMessage({ id: 'stats.empty.title' })}
                  description={intl.formatMessage({ id: 'stats.empty.hint' })}
                />
              )
            }
            teamSize={session.playersPerTeam}
          />
        )}
      />
    </SessionHub>
  )
}
